import psycopg
import os
from dotenv import load_dotenv

load_dotenv()

DB_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/muleguard"
)

conn = psycopg.connect(DB_URL)
cur = conn.cursor()

cur.execute("""
    SELECT column_name, data_type
    FROM information_schema.columns
    WHERE table_name = 'risk_scores'
    ORDER BY ordinal_position
""")

print("RISK_SCORES COLUMNS:")

for column_name, data_type in cur.fetchall():
    print(f"{column_name} | {data_type}")

cur.close()
conn.close()