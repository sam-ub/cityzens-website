"""Upload the homepage hero video files to S3 so CloudFront can serve them.

The videos are gitignored (see .gitignore), so they never reach GitHub or the
build. They live in the media bucket under hero/video/, which the CloudFront
distribution (d1ysxofx1b4k09.cloudfront.net) exposes publicly.

Credentials come from the environment (AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY,
AWS_REGION, S3_BUCKET_NAME, MEDIA_CDN_URL), or from a .env file such as the
backend's:

    python scripts/upload-hero-video.py --env-file ../cityzen_backend/.env

Files already in the bucket with the same size are skipped; pass --force to
re-upload. Objects are cached for a year, so a changed video needs a new file
name (or a CloudFront invalidation), not a re-upload under the same name.
"""

import argparse
import mimetypes
import os
import re
import sys
import urllib.request
from pathlib import Path

import boto3
from botocore.exceptions import ClientError

HERO_DIR = Path(__file__).resolve().parent.parent / "public" / "hero" / "video"
KEY_PREFIX = "hero/video/"
CACHE_CONTROL = "public, max-age=31536000"

# The files HeroVideo.tsx loads. The .webm cut is not referenced, so it stays local.
FILES = [
    "cityzens-hero-lagos-poster.jpg",
    "cityzens-hero-lagos-720p-av1.mp4",
    "cityzens-hero-lagos-720p.mp4",
    "cityzens-hero-lagos-1080p-av1.mp4",
    "cityzens-hero-lagos-1080p.mp4",
]


def load_env_file(path: Path) -> None:
    for line in path.read_text(encoding="utf-8").splitlines():
        match = re.match(r"^\s*([A-Z0-9_]+)\s*=\s*(.*)$", line)
        if match:
            os.environ.setdefault(match[1], match[2].strip().strip("\"'"))


def remote_size(s3, bucket: str, key: str) -> int | None:
    try:
        return s3.head_object(Bucket=bucket, Key=key)["ContentLength"]
    except ClientError as error:
        if error.response["Error"]["Code"] in ("404", "NoSuchKey"):
            return None
        raise


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--env-file", type=Path, help=".env file holding the AWS settings")
    parser.add_argument("--force", action="store_true", help="re-upload files that already exist")
    args = parser.parse_args()

    if args.env_file:
        load_env_file(args.env_file)
    missing = [k for k in ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "S3_BUCKET_NAME") if not os.environ.get(k)]
    if missing:
        print(f"Missing settings: {', '.join(missing)}", file=sys.stderr)
        return 1

    bucket = os.environ["S3_BUCKET_NAME"]
    cdn = os.environ.get("MEDIA_CDN_URL", "https://d1ysxofx1b4k09.cloudfront.net").rstrip("/")
    s3 = boto3.client(
        "s3",
        aws_access_key_id=os.environ["AWS_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["AWS_SECRET_ACCESS_KEY"],
        region_name=os.environ.get("AWS_REGION", "us-east-1"),
    )

    failed = False
    for name in FILES:
        local = HERO_DIR / name
        key = KEY_PREFIX + name
        if not local.exists():
            print(f"MISSING  {local}")
            failed = True
            continue

        size = local.stat().st_size
        if not args.force and remote_size(s3, bucket, key) == size:
            print(f"skip     {name} (already uploaded)")
        else:
            content_type = mimetypes.guess_type(name)[0] or "application/octet-stream"
            s3.upload_file(
                str(local), bucket, key,
                ExtraArgs={"ContentType": content_type, "CacheControl": CACHE_CONTROL},
            )
            print(f"uploaded {name} ({size / 1_000_000:.1f} MB)")

        url = f"{cdn}/{key}"
        request = urllib.request.Request(url, method="HEAD")
        try:
            with urllib.request.urlopen(request) as response:
                print(f"  ok     {url} [{response.status}]")
        except Exception as error:
            print(f"  FAIL   {url} [{error}]")
            failed = True

    print(f"\nHERO_BASE = '{cdn}/{KEY_PREFIX.rstrip('/')}'")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
