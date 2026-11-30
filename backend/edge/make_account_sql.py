"""Prepare one account insert later; this script never changes a database."""
import argparse
import getpass
import hashlib
import re
import secrets
from pathlib import Path


def quote(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("username")
    parser.add_argument("--name", required=True)
    parser.add_argument("--role", required=True, choices=("user", "admin"))
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    username = args.username.strip().lower()
    if not re.fullmatch(r"[a-z0-9._-]{1,64}", username) or not args.name.strip():
        parser.error("Username must contain 1–64 letters, numbers, dots, dashes or underscores; name is required.")
    password = getpass.getpass("New password (at least 12 characters): ")
    if len(password) < 12 or password != getpass.getpass("Confirm password: "):
        parser.error("Password is too short or does not match.")
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 310_000)
    if args.out.exists():
        parser.error("Output file already exists; choose a new path.")
    statement = (
        "INSERT INTO accounts(username, display_name, role, password_salt, password_hash) VALUES ("
        f"{quote(username)}, {quote(args.name.strip())}, {quote(args.role)}, "
        f"{quote(salt.hex())}, {quote(digest.hex())});\n"
    )
    args.out.write_text(statement, encoding="utf-8")
    print(f"Prepared {args.out}. No account was added to any database.")


if __name__ == "__main__":
    main()
