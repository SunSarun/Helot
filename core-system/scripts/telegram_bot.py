"""Listen for Telegram /start messages so campaigns can reach the people who opted in.

Run continuously:   python -m scripts.telegram_bot
Apply waiting messages once and exit:   python -m scripts.telegram_bot --once
"""

import argparse
import logging

from crm import telegram, telegram_bot


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--once", action="store_true", help="apply waiting updates once and exit")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    if not args.once:
        telegram_bot.run_forever()
        return 0
    if not telegram.current_token():
        logging.error("Save the Telegram bot token in Settings first.")
        return 1
    telegram_bot.sync_if_idle()
    status = telegram_bot.status()
    if status["lastError"]:
        logging.error(status["lastError"])
        return 1
    logging.info("Telegram updates applied.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
