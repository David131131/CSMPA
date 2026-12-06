"""Refresh the small public snapshot from the two official CS2 Steam RSS feeds."""
import argparse
import json
import re
import subprocess
from datetime import timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from tempfile import NamedTemporaryFile
from xml.etree import ElementTree

SOURCE = "https://store.steampowered.com/feeds/news/app/730/"
SNAPSHOT = Path(__file__).resolve().parents[1] / "public" / "steam-news.json"
ARTICLE = re.compile(r"https://store\.steampowered\.com/news/app/730/view/(\d+)")
TOPICS = {
    "MAPS": "maps",
    "GAMEPLAY": "gameplay",
    "GAME": "gameplay",
    "MAP SCRIPTING": "map-scripting",
    "UI": "interface",
    "ANIMATION": "animation",
    "MUSIC": "music",
    "X-RAY SCANNER": "x-ray",
    "MISC": "other",
}


def download(url):
    return subprocess.run(
        ["curl", "--fail", "--silent", "--show-error", "--location", "--max-time", "20", url],
        check=True,
        capture_output=True,
    ).stdout


def source_topics(description):
    topics = []
    for label in re.findall(r"\[\s*([A-Z0-9][A-Z0-9 -]{1,43}?)\s*\]", description):
        topic = "major" if label.endswith(" MAJOR") else TOPICS.get(label)
        if topic and topic not in topics:
            topics.append(topic)
    return topics[:3]


def read_feed(language):
    root = ElementTree.fromstring(download(f"{SOURCE}?l={language}"))
    articles = {}
    for item in root.findall("./channel/item"):
        article = ARTICLE.fullmatch(item.findtext("link", ""))
        title = item.findtext("title", "").strip()
        if not article or not title:
            continue
        published = parsedate_to_datetime(item.findtext("pubDate", "")).astimezone(timezone.utc)
        articles[article.group(1)] = (title, published.isoformat(), item.findtext("description", ""))
    if not articles:
        raise ValueError(f"No official CS2 announcements in the {language} feed")
    return articles


def refresh():
    english = read_feed("english")
    chinese = read_feed("schinese")
    items = []
    for article_id, (title, published_at, body) in english.items():
        localized_title = chinese.get(article_id, ("", "", ""))[0]
        titles = {"en": title}
        if localized_title and localized_title != title:
            titles["zh-CN"] = localized_title
        items.append({
            "id": article_id,
            "published_at": published_at,
            "titles": titles,
            "topics": source_topics(body),
        })
    return {"items": sorted(items, key=lambda item: item["published_at"], reverse=True)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--previous-url", help="Published snapshot to use if Steam is unavailable")
    args = parser.parse_args()
    try:
        snapshot = refresh()
    except (OSError, ValueError, ElementTree.ParseError, subprocess.CalledProcessError) as error:
        if not args.previous_url:
            raise
        print(f"Steam refresh failed ({error}). Trying the published snapshot.")
        try:
            previous = json.loads(download(args.previous_url))
            baseline = json.loads(SNAPSHOT.read_bytes())
            if previous["items"][0]["published_at"] < baseline["items"][0]["published_at"]:
                return
            snapshot = previous
        except (OSError, ValueError, TypeError, KeyError, IndexError, subprocess.CalledProcessError):
            print("The published snapshot is unavailable. Keeping the bundled snapshot.")
            return

    with NamedTemporaryFile(mode="w", encoding="utf-8", dir=SNAPSHOT.parent, delete=False) as output:
        json.dump(snapshot, output, ensure_ascii=False, indent=2)
        output.write("\n")
    Path(output.name).replace(SNAPSHOT)
    print(f"Saved {len(snapshot['items'])} official Steam announcements")


if __name__ == "__main__":
    main()
