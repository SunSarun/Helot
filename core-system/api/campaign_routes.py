"""Staff API routes for client contacts and campaigns."""

import re

from crm import campaigns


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
