DROP TABLE IF EXISTS investigators;

CREATE TABLE investigators (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(50) DEFAULT 'investigator',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO investigators (email, password_hash, role)
VALUES (
    'investigator@muleguard.local',
    'MuleGuard123!',
    'investigator'
);