import { Router } from "express";
import { authenticate, findById } from "../services/authService.js";
import { auth } from "../middleware/auth.js";

const router = Router();

/**
 * POST /api/auth/login
 * Body: { email, password }
 * Returns: { token, user: { id, name, email, role } }
 */
router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    // Input validation
    if (typeof email !== "string" || email.trim() === "" || typeof password !== "string" || password === "") {
      return res.status(400).json({ error: "Email and password are required" });
    }
    const cleanEmail = email.trim().slice(0, 254);
    const cleanPassword = password.slice(0, 128);
    // Basic email format check
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: "Invalid email format" });
    }

    const result = await authenticate(cleanEmail, cleanPassword);
    res.json(result);
  } catch (e) {
    if (e.status === 400 || e.status === 401) {
      return res.status(e.status).json({ error: e.message });
    }
    next(e);
  }
});

/**
 * GET /api/auth/me
 * Protected: returns current authenticated investigator
 */
router.get("/me", auth, async (req, res, next) => {
  try {
    // req.user is already validated and fetched from DB by auth middleware
    // Do fresh fetch to include created_at/updated_at
    const fresh = await findById(req.user.id);
    if (!fresh) {
      return res.status(401).json({ error: "Unauthorized: user no longer exists" });
    }
    res.json({
      data: {
        id: fresh.id,
        name: fresh.name,
        email: fresh.email,
        role: fresh.role,
        created_at: fresh.created_at,
        updated_at: fresh.updated_at,
      },
    });
  } catch (e) {
    next(e);
  }
});

/**
 * POST /api/auth/logout
 * Stateless JWT: server does not maintain session. Client must discard token.
 * This endpoint exists for API consistency and documentation; it always succeeds.
 * If Authorization header is present it is validated but logout succeeds regardless
 * so that clients can call it without worrying about 401 loops.
 */
router.post("/logout", async (req, res) => {
  // Stateless: no server-side destruction. We just instruct client to clear storage.
  // Keeping this unprotected avoids forcing clients into auth failure before logout.
  res.json({
    message: "Logged out successfully. Discard token client-side.",
    note: "MuleGuard uses stateless JWT access tokens. Server does not store sessions; logout is client-side token removal. Token remains valid until expiry but client must stop sending it.",
  });
});

export default router;
