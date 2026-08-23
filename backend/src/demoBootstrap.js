import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { spawn } from "child_process";
import { pool } from "./db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function findSyntheticCsvs() {
  const candidates = [
    path.resolve(__dirname, "../../data/synthetic"),
    path.resolve(__dirname, "../data/synthetic"),
    path.resolve(process.cwd(), "data/synthetic"),
    path.resolve(process.cwd(), "../data/synthetic"),
    path.resolve(process.cwd(), "../../data/synthetic"),
    path.resolve(__dirname, "../data/synthetic"),
    path.resolve(__dirname, "../../backend/data/synthetic"),
  ];
  for (const dir of candidates) {
    const acc = path.join(dir, "accounts.csv");
    const tx = path.join(dir, "transactions.csv");
    try {
      if (fs.existsSync(acc) && fs.existsSync(tx)) {
        return { dir, acc, tx };
      }
    } catch {}
  }
  return null;
}

function findPipeline() {
  const candidates = [
    path.resolve(__dirname, "../../ml/run_pipeline.py"),
    path.resolve(__dirname, "../ml/run_pipeline.py"),
    path.resolve(process.cwd(), "ml/run_pipeline.py"),
    path.resolve(process.cwd(), "../ml/run_pipeline.py"),
    path.resolve(process.cwd(), "../../ml/run_pipeline.py"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function findProcessedCsvs() {
  const candidates = [
    path.resolve(__dirname, "../../data/processed"),
    path.resolve(__dirname, "../data/processed"),
    path.resolve(process.cwd(), "data/processed"),
    path.resolve(process.cwd(), "../data/processed"),
    path.resolve(process.cwd(), "../../data/processed"),
    path.resolve(__dirname, "../../backend/data/processed"),
    path.resolve(__dirname, "../data/processed"),
  ];
  for (const dir of candidates) {
    const feat = path.join(dir, "features.csv");
    const risk = path.join(dir, "risk_scores.csv");
    if (fs.existsSync(feat) && fs.existsSync(risk)) {
      return { dir, feat, risk };
    }
  }
  return null;
}

async function loadProcessedFallback(client) {
  const processed = findProcessedCsvs();
  if (!processed) {
    console.warn("[demo] Processed fallback CSVs not found (features.csv/risk_scores.csv) — cannot populate without Python");
    return null;
  }
  console.log(`[demo] Found processed fallback in ${processed.dir} — loading account_features & risk_scores without Python`);
  const { rows: featRows } = parseCsv(processed.feat);
  const { rows: riskRows } = parseCsv(processed.risk);

  // Insert features
  for (const r of featRows) {
    await client.query(
      `INSERT INTO account_features (account_id, total_in, total_out, cnt_in, cnt_out, unique_senders, unique_receivers, avg_amount, max_amount, tx_count, inflow_outflow_ratio, fan_in_score, fan_out_score, activity_duration_hours, velocity_per_hour)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) ON CONFLICT (account_id) DO NOTHING`,
      [
        r.account_id, r.total_in, r.total_out, r.cnt_in, r.cnt_out, r.unique_senders, r.unique_receivers,
        r.avg_amount, r.max_amount, r.tx_count, r.inflow_outflow_ratio, r.fan_in_score, r.fan_out_score,
        r.activity_duration_hours, r.velocity_per_hour,
      ]
    );
  }
  console.log(`[demo] account_features fallback loaded: ${featRows.length}`);

  // Insert risk_scores — reasons is JSON
  for (const r of riskRows) {
    // risk_scores.csv has reasons as JSON string (may be quoted)
    let reasons = r.reasons;
    try {
      // CSV parse may have kept JSON as string with "" escaping; try to parse
      if (typeof reasons === "string" && reasons.startsWith('"') && reasons.endsWith('"')) {
        reasons = JSON.parse(reasons.slice(1, -1).replace(/""/g, '"'));
      } else if (typeof reasons === "string") {
        reasons = JSON.parse(reasons);
      }
    } catch {
      reasons = [];
    }
    const reasonsJson = JSON.stringify(reasons);
    await client.query(
      `INSERT INTO risk_scores (account_id, ml_score, rule_score, graph_score, final_score, risk_level, reasons)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb) ON CONFLICT (account_id) DO NOTHING`,
      [r.account_id, r.ml_score, r.rule_score, r.graph_score, r.final_score, r.risk_level, reasonsJson]
    );
  }
  console.log(`[demo] risk_scores fallback loaded: ${riskRows.length}`);
  return { features: featRows.length, risk: riskRows.length };
}

function parseCsv(filePath) {
  const text = fs.readFileSync(filePath, "utf-8");
  const lines = text.trim().split("\n");
  const header = lines[0].split(",").map((h) => h.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    // Simple split, no quoted commas in this dataset except maybe name with space but not comma
    const cols = line.split(",");
    const obj = {};
    header.forEach((h, idx) => (obj[h] = cols[idx]));
    rows.push(obj);
  }
  return { header, rows };
}

async function loadCsvs(client, accPath, txPath) {
  const { rows: accRows } = parseCsv(accPath);
  const { rows: txRows } = parseCsv(txPath);

  console.log(`[demo] Accounts CSV: ${accRows.length}, Transactions CSV: ${txRows.length}`);

  // Insert accounts
  for (const r of accRows) {
    await client.query("INSERT INTO accounts (id, name, type, created_at) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO NOTHING", [
      r.id,
      r.name,
      r.type,
      r.created_at,
    ]);
  }
  console.log(`[demo] Accounts loaded: ${accRows.length}`);

  // Insert transactions
  let insertedTx = 0;
  for (const r of txRows) {
    await client.query(
      "INSERT INTO transactions (id, from_account, to_account, amount, timestamp, type, is_fraud_label) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (id) DO NOTHING",
      [r.id, r.from_account, r.to_account, r.amount, r.timestamp, r.type, parseInt(r.is_fraud_label, 10)]
    );
    insertedTx++;
  }
  console.log(`[demo] Transactions loaded: ${insertedTx}`);

  return { accounts: accRows.length, transactions: insertedTx };
}

function checkPythonAvailable() {
  return new Promise((resolve) => {
    const candidates = ["python", "python3"];
    let tried = 0;
    const tryNext = () => {
      if (tried >= candidates.length) return resolve(null);
      const cmd = candidates[tried++];
      const proc = spawn(cmd, ["--version"], { stdio: "ignore" });
      proc.on("error", () => tryNext());
      proc.on("close", (code) => {
        if (code === 0) resolve(cmd);
        else tryNext();
      });
    };
    tryNext();
  });
}

async function runPipeline(pythonCmd, pipelinePath) {
  return new Promise((resolve, reject) => {
    console.log(`[demo] Running ML pipeline via ${pythonCmd} ${pipelinePath} ...`);
    const proc = spawn(pythonCmd, [pipelinePath], {
      env: { ...process.env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    proc.stdout?.on("data", (d) => (out += d.toString()));
    proc.stderr?.on("data", (d) => (err += d.toString()));
    proc.on("error", (e) => reject(e));
    proc.on("close", (code) => {
      if (out) console.log(out.slice(0, 3000));
      if (err) console.error(err.slice(0, 2000));
      if (code === 0) resolve({ out, err });
      else reject(new Error(`Pipeline exited ${code}: ${err.slice(0, 500)}`));
    });
  });
}

export async function runDemoBootstrap() {
  if (process.env.LOAD_DEMO_DATA !== "1") {
    console.log("[demo] LOAD_DEMO_DATA not set to 1 — skipping demo bootstrap");
    return { skipped: true, reason: "LOAD_DEMO_DATA != 1" };
  }
  console.log("[demo] LOAD_DEMO_DATA=1");

  // Check if data already exists — do NOT reload if accounts >0
  const countRes = await pool.query("SELECT COUNT(*) FROM accounts");
  const count = parseInt(countRes.rows[0].count, 10);
  if (count > 0) {
    console.log("[demo] Existing data detected; skipping demo bootstrap");
    return { skipped: true, reason: "accounts >0", count };
  }

  console.log("[demo] Production database is empty; loading synthetic dataset...");

  const csvs = findSyntheticCsvs();
  if (!csvs) {
    console.error("[demo] Synthetic CSVs not found (tried data/synthetic/accounts.csv). Ensure data/synthetic/*.csv are committed or available on Render. Checked: ../../data/synthetic, ../data/synthetic, data/synthetic, etc.");
    throw new Error("Synthetic CSVs not found — cannot bootstrap demo data");
  }
  console.log(`[demo] Found CSVs in ${csvs.dir}`);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { accounts, transactions } = await loadCsvs(client, csvs.acc, csvs.tx);
    await client.query("COMMIT");
    console.log(`[demo] Accounts loaded: ${accounts}`);
    console.log(`[demo] Transactions loaded: ${transactions}`);

    // Try ML pipeline
    const pipelinePath = findPipeline();
    if (!pipelinePath) {
      console.warn("[demo] ml/run_pipeline.py not found — skipping ML, accounts/transactions loaded but risk_scores will remain empty");
      return { accounts, transactions, pipeline: "skipped — pipeline not found" };
    }

    const pythonCmd = await checkPythonAvailable();
    if (!pythonCmd) {
      console.warn("[demo] Python not available on this host (tried python/python3) — trying processed fallback");
      const fb = await loadProcessedFallback(client);
      if (fb) {
        console.log("[demo] ML pipeline completed via fallback");
        return { accounts, transactions, pipeline: "completed via fallback", features: fb.features, risk: fb.risk };
      }
      console.warn("[demo] Skipping ML pipeline. Run locally: DATABASE_URL=<prod> python ml/run_pipeline.py");
      return { accounts, transactions, pipeline: "skipped — python not found and no fallback" };
    }

    try {
      await runPipeline(pythonCmd, pipelinePath);
      console.log("[demo] ML pipeline completed");
      const r1 = await pool.query("SELECT COUNT(*) FROM account_features");
      const r2 = await pool.query("SELECT COUNT(*) FROM risk_scores");
      console.log(`[demo] account_features: ${r1.rows[0].count}, risk_scores: ${r2.rows[0].count}`);
      return { accounts, transactions, pipeline: "completed", features: parseInt(r1.rows[0].count, 10), risk: parseInt(r2.rows[0].count, 10) };
    } catch (e) {
      console.error("[demo] ML pipeline failed:", e.message);
      console.warn("[demo] Trying processed fallback...");
      const fb = await loadProcessedFallback(client);
      if (fb) {
        console.log("[demo] ML pipeline completed via fallback after failure");
        return { accounts, transactions, pipeline: "completed via fallback", features: fb.features, risk: fb.risk };
      }
      console.warn("[demo] Accounts/transactions loaded but pipeline failed — risk_scores may be empty. Run manually: DATABASE_URL=<prod> python ml/run_pipeline.py");
      return { accounts, transactions, pipeline: "failed", error: e.message };
    }
  } catch (e) {
    try { await client.query("ROLLBACK"); } catch {}
    console.error("[demo] Demo bootstrap failed:", e.message);
    throw e;
  } finally {
    client.release();
  }
}
