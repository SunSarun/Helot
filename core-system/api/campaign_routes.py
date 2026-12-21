"""Staff API routes for client contacts and campaigns."""

import re

from crm import campaigns, telegram_bot


def _result(key, value, status=200):
    if value is None:
        return 404, {"error": "Record not found."}
    return status, {key: value}


def route(method, path, payload, actor, visible_clients, can_manage):
    if path == "/api/contacts" and method == "GET":
        return _result("contacts", campaigns.list_contacts(visible_clients(), can_manage))
    if not can_manage:
        return 403, {"error": "Your role does not allow that change."}

    contact = re.fullmatch(r"/api/contacts(?:/([\w-]+))?", path)
    if contact:
        contact_id = contact[1]
        if method == "POST" and not contact_id:
            return _result("contact", campaigns.save_contact(payload, visible_clients()), 201)
        if method in ("PATCH", "PUT") and contact_id:
            return _result("contact", campaigns.save_contact(payload, visible_clients(), contact_id))

    campaign = re.fullmatch(r"/api/campaigns(?:/([\w-]+)(?:/recipients/([\w-]+))?)?", path)
    send = re.fullmatch(r"/api/campaigns/([\w-]+)/send", path)
    if send and method == "POST":
        return _result("result", campaigns.send_campaign(send[1], actor))
    if campaign:
        campaign_id, contact_id = campaign.groups()
        if method == "GET" and not contact_id:
            if campaign_id:
                return _result("campaign", campaigns.get_campaign(campaign_id))
            return _result("campaigns", campaigns.list_campaigns())
        if method == "POST" and not campaign_id:
            return _result("campaign", campaigns.save_campaign(payload, visible_clients(), actor), 201)
        if method in ("PATCH", "PUT") and campaign_id:
            clients = visible_clients() if not contact_id and payload.get("action") not in {"archive", "restore", "complete"} else []
            return _result("campaign", campaigns.save_campaign(payload, clients, actor, campaign_id, contact_id))

    return 404, {"error": "Record or page not found."}


def telegram_route(method, path, payload, visible_clients, can_manage):
    """People who started the Telegram bot, invite links, and manual linking to contacts."""
    if not can_manage:
        return 403, {"error": "Your role does not allow that change."}
    if path == "/api/telegram/subscribers" and method == "GET":
        return 200, telegram_bot.list_subscribers(visible_clients())
    if path == "/api/telegram/sync" and method == "POST":
        telegram_bot.sync_if_idle()
        return 200, telegram_bot.list_subscribers(visible_clients())
    if path == "/api/telegram/invites" and method == "POST":
        return _result("invite", telegram_bot.invite_link(payload, visible_clients()), 201)
    subscriber = re.fullmatch(r"/api/telegram/subscribers/(-?[0-9]{1,20})", path)
    if subscriber and method in ("PATCH", "PUT"):
        result = telegram_bot.link_subscriber(subscriber[1], payload, visible_clients())
        return (404, {"error": "Record not found."}) if result is None else (200, result)
    return 404, {"error": "Record or page not found."}
