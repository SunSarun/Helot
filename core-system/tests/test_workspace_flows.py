"""Integration coverage for progress, reservations, and customer access."""

import base64
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from api.routes import dispatch
from crm import database
from crm.config import DatabaseConfig


class WorkspaceFlowsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        directory = TemporaryDirectory()
        cls.addClassCleanup(directory.cleanup)
        config = DatabaseConfig("test", sqlite_path=Path(directory.name) / "workspace.db")
        database_override = patch.object(database, "DATABASE", config)
        database_override.start()
        cls.addClassCleanup(database_override.stop)
        database.init_db()

    def api(self, method, path, payload=None, cookie="", status=200):
        actual, data, headers = dispatch(method, "/api" + path, "application/json", json.dumps(payload or {}).encode(), cookie, False)
        self.assertEqual(actual, status, data)
        return data, headers.get("Set-Cookie", "").partition(";")[0]

    def login(self, email="admin@email.com", password="admin"):
        return self.api("POST", "/auth/login", {"email": email, "password": password})

    def customer(self, administrator_cookie, company_id, email):
        invitation, _ = self.api("POST", "/users", {
            "role": "Customer", "name": email.partition("@")[0], "email": email, "customerClientId": company_id,
        }, administrator_cookie, status=201)
        return self.api("POST", "/auth/accept", {"token": invitation["token"], "password": "portal-test-password"})

    def test_health_reflects_database_readiness_even_when_cache_is_unavailable(self):
        ready, _ = self.api("GET", "/health")
        self.assertEqual((ready["service"], ready["status"], ready["databaseMode"]), ("shalom-crm", "ok", "test"))
        with patch("api.routes.cache.status", return_value="unavailable"):
            degraded, _ = self.api("GET", "/health")
            self.assertEqual(degraded["cacheStatus"], "unavailable")
            self.assertEqual(degraded["status"], "ok")
        with patch("api.routes.database.healthy", return_value=False):
            down, _ = self.api("GET", "/health", status=503)
            self.assertEqual(down["status"], "unavailable")

    def test_customer_workspace_progress_and_files_stay_company_scoped(self):
        staff, admin = self.login()
        client_one = staff["clients"][0]["id"]
        client_two = staff["clients"][1]["id"]
        customer, first_cookie = self.customer(admin, client_one, "portal-one@example.com")
        _, second_cookie = self.customer(admin, client_two, "portal-two@example.com")
        self.assertEqual([client["id"] for client in customer["clients"]], [client_one])
        self.assertEqual(customer["user"]["role"], "User")
        self.assertNotIn("notes", customer["clients"][0])
        self.assertFalse(customer["users"] or customer["tasks"] or customer["invoices"])

        before = {item["id"] for item in staff["engagements"]}
        staff, _ = self.api("POST", "/engagements", {"clientId": client_one, "serviceId": "srv-ai"}, admin, status=201)
        service = next(service for service in staff["engagements"] if service["id"] not in before)
        service_id = service["id"]
        update = {"stageId": "collection", "status": "Completed", "dueDate": "2027-01-09", "customerNote": "Documents received."}
        self.api("PATCH", f"/engagements/{service_id}/progress", update, first_cookie, status=403)
        self.api("PATCH", f"/engagements/{service_id}/progress", {**update, "dueDate": "2027-02-30"}, admin, status=400)
        self.api("PATCH", f"/engagements/{service_id}/progress", update, admin)
        customer, _ = self.api("GET", "/bootstrap", cookie=first_cookie)
        progress = next(item["progress"] for item in customer["engagements"] if item["id"] == service_id)
        self.assertEqual(progress["percent"], 25)
        self.assertEqual(progress["stages"][0]["customerNote"], update["customerNote"])
        documents = [record for record in customer["documents"] if record["engagementId"] == service_id]
        self.assertEqual(len(documents), 3)
        self.assertTrue(all(not record["hasAttachment"] and "notes" not in record for record in documents))
        self.api("GET", f"/documents/{documents[0]['id']}/attachment", cookie=first_cookie, status=403)

        self.api("POST", "/chat", {"clientId": client_two}, first_cookie, status=404)
        thread, _ = self.api("POST", "/chat", {"clientId": client_one}, first_cookie)
        chat_id = thread["thread"]["id"]
        same_thread, _ = self.api("POST", "/chat", {"clientId": client_one}, admin)
        self.assertEqual(same_thread["thread"]["id"], chat_id)
        post = {"body": "Please confirm this file arrived.", "fileName": "statement.txt", "fileData": base64.b64encode(b"sample").decode(), "requestId": "unique-test-message-retry"}
        first, _ = self.api("POST", f"/chat/{chat_id}/messages", post, first_cookie)
        repeated, _ = self.api("POST", f"/chat/{chat_id}/messages", post, first_cookie)
        self.assertEqual(first, repeated)
        detail, _ = self.api("GET", f"/chat/{chat_id}", cookie=admin)
        self.assertEqual(detail["messages"], [first["message"]])
        file_path = f"/chat/{chat_id}/messages/{first['message']['id']}/attachment"
        file, _ = self.api("GET", file_path, cookie=admin)
        self.assertEqual(base64.b64decode(file["fileData"]), b"sample")
        self.api("GET", file_path, cookie=second_cookie, status=404)
        self.api("GET", f"/chat/{chat_id}", cookie=second_cookie, status=404)
        self.api("PATCH", f"/chat/{chat_id}", {"archived": True}, first_cookie, status=404)
        self.api("PATCH", f"/chat/{chat_id}", {"archived": True}, admin)
        self.api("POST", f"/chat/{chat_id}/messages", {"body": "Follow-up"}, first_cookie, status=400)
        self.api("GET", f"/chat/{chat_id}", cookie=first_cookie)
        self.api("PATCH", f"/chat/{chat_id}", {"archived": False}, admin)
        self.api("POST", f"/chat/{chat_id}/messages", {"body": "Received."}, admin)
        self.api("PATCH", f"/users/{customer['user']['id']}", {"role": "Administrator"}, admin, status=400)
        self.api("PATCH", f"/users/{customer['user']['id']}", {"customerClientId": client_two}, admin, status=400)
        self.api("PATCH", f"/users/{customer['user']['id']}", {"status": "Inactive"}, admin)
        self.api("GET", "/bootstrap", cookie=first_cookie, status=401)

    def test_agent_can_update_assigned_progress_and_tasks_within_scope(self):
        workspace, agent = self.login("user@email.com", "user")
        user = workspace["user"]
        self.assertEqual(user["role"], "Agent")
        self.assertTrue(user["permissions"]["servicesManage"])
        self.assertNotIn("contractsManage", user["permissions"])
        self.assertFalse(workspace["documents"] or workspace["invoices"])
        self.assertTrue(all(not item["fee"] for item in workspace["engagements"]))

        own_service = workspace["engagements"][0]["id"]
        self.api("PATCH", f"/engagements/{own_service}/progress", {
            "stageId": "review", "status": "In Progress",
        }, agent)
        self.api("PATCH", f"/engagements/{own_service}", {"status": "Completed"}, agent, status=403)
        self.api("POST", "/engagements", {"clientId": workspace["clients"][0]["id"]}, agent, status=403)

        admin_workspace, admin = self.login()
        visible_clients = {item["id"] for item in workspace["clients"]}
        other_service = next(item for item in admin_workspace["engagements"] if item["clientId"] not in visible_clients)
        self.api("PATCH", f"/engagements/{other_service['id']}/progress", {
            "stageId": "review", "status": "In Progress",
        }, agent, status=404)
        task_workspace, _ = self.api("POST", "/tasks", {
            "title": "Assigned agent task", "clientId": workspace["clients"][0]["id"], "assignee": user["name"],
        }, admin, status=201)
        task_id = next(task["id"] for task in task_workspace["tasks"] if task["title"] == "Assigned agent task")
        self.api("PATCH", f"/tasks/{task_id}", {"status": "Review"}, agent)
        self.api("PATCH", f"/tasks/{task_id}", {"status": "Completed", "isOverdue": True}, agent, status=403)
        self.api("POST", f"/tasks/{task_id}/remind", {}, agent, status=403)
        self.api("GET", "/users", cookie=agent, status=403)

    def test_internal_chat_keeps_messages_and_files_between_staff_participants(self):
        workspace, admin = self.login()
        outsider_data, outsider = self.login("user@email.com", "user")
        customer_data, customer = self.customer(admin, workspace["clients"][0]["id"], "chat-client@example.com")
        invite, _ = self.api("POST", "/users", {
            "name": "Internal Chat Finance", "email": "chat-finance@example.com", "role": "Finance Employee",
        }, admin, status=201)
        colleague_data, colleague = self.api("POST", "/auth/accept", {
            "token": invite["token"], "password": "staff-chat-test-password",
        })
        colleague_id = colleague_data["user"]["id"]
        inbox, _ = self.api("GET", "/internal-chat", cookie=admin)
        members = {member["id"] for member in inbox["members"]}
        self.assertIn(colleague_id, members)
        self.assertIn(outsider_data["user"]["id"], members)
        self.assertNotIn(workspace["user"]["id"], members)
        self.assertNotIn(customer_data["user"]["id"], members)
        self.api("POST", "/internal-chat", {"recipientId": customer_data["user"]["id"]}, admin, status=404)
        self.api("POST", "/internal-chat", {"recipientId": workspace["user"]["id"]}, admin, status=404)
        opened, _ = self.api("POST", "/internal-chat", {"recipientId": colleague_id}, admin)
        same, _ = self.api("POST", "/internal-chat", {"recipientId": workspace["user"]["id"]}, colleague)
        thread_id = opened["thread"]["id"]
        self.assertEqual(same["thread"]["id"], thread_id)
        self.assertEqual(opened["thread"]["recipientName"], colleague_data["user"]["name"])

        path = f"/internal-chat/{thread_id}"
        attachment = base64.b64encode(b"Team only").decode()
        payload = {"body": "Please review.", "fileName": "review.txt", "fileData": attachment, "requestId": "internal-chat-test-id"}
        sent, _ = self.api("POST", path + "/messages", payload, admin)
        repeated, _ = self.api("POST", path + "/messages", payload, admin)
        self.assertTrue(sent["message"]["own"])
        self.assertEqual(sent, repeated)
        detail, _ = self.api("GET", path, cookie=colleague)
        self.assertEqual(detail["messages"], [{**sent["message"], "own": False}])
        file_path = path + f"/messages/{sent['message']['id']}/attachment"
        file, _ = self.api("GET", file_path, cookie=colleague)
        self.assertEqual(file["fileData"], attachment)
        reply, _ = self.api("POST", path + "/messages", {"body": "Reviewed."}, colleague)
        self.assertTrue(reply["message"]["own"])
        inbox, _ = self.api("GET", "/internal-chat", cookie=outsider)
        self.assertNotIn(thread_id, {thread["id"] for thread in inbox["threads"]})
        self.api("GET", path, cookie=outsider, status=404)
        self.api("GET", file_path, cookie=outsider, status=404)
        self.api("POST", path + "/messages", {"body": "Outside the conversation."}, outsider, status=404)
        self.api("GET", path, cookie=customer, status=403)
        self.api("GET", file_path, cookie=customer, status=403)
        self.api("GET", path.replace("/internal-chat", "/chat"), cookie=admin, status=404)
        self.api("POST", "/chat", {"clientId": workspace["clients"][0]["id"]}, colleague, status=403)

        self.api("PATCH", f"/users/{colleague_id}", {"status": "Inactive"}, admin)
        detail, _ = self.api("GET", path, cookie=admin)
        self.assertFalse(detail["thread"]["canSend"])
        self.api("POST", path + "/messages", {"body": "Are you available?"}, admin, status=400)

    def test_service_type_edits_apply_to_future_assignments(self):
        workspace, admin = self.login()
        client_id = workspace["clients"][0]["id"]
        _, customer = self.customer(admin, client_id, "catalog-edits@example.com")
        _, agent = self.login("user@email.com", "user")
        service = {
            "name": "Catalog edit test", "cycle": "Annual", "defaultFee": "75.50",
            "requiredDocs": ["Original checklist item"],
        }
        catalog, _ = self.api("POST", "/services", service, admin, status=201)
        service_id = next(item["id"] for item in catalog["services"] if item["name"] == service["name"])
        assignment = {"clientId": client_id, "serviceId": service_id}
        before, _ = self.api("POST", "/engagements", assignment, admin, status=201)
        original = next(item for item in before["engagements"] if item["serviceId"] == service_id)
        with database.get_connection() as conn:
            conn.execute("DELETE FROM engagement_service_checklists WHERE engagement_id = ?", (original["id"],))

        path = f"/services/{service_id}"
        changes = {"name": "Updated catalog edit test", "defaultFee": "105", "requiredDocs": ["New checklist item"]}
        self.api("PATCH", path, changes, agent, status=403)
        self.api("PATCH", path, {"name": "Monthly Tax Compliance"}, admin, status=400)
        self.api("PATCH", "/services/srv-missing", changes, admin, status=404)
        updated, _ = self.api("PATCH", path, changes, admin)
        self.assertEqual(next(item for item in updated["services"] if item["id"] == service_id)["name"], changes["name"])
        after, _ = self.api("POST", "/engagements", assignment, admin, status=201)
        original = next(item for item in after["engagements"] if item["id"] == original["id"])
        added = next(item for item in after["engagements"] if item["serviceId"] == service_id and item["id"] != original["id"])
        self.assertEqual((original["serviceName"], original["fee"]), (service["name"], "$75.50"))
        self.assertEqual((added["serviceName"], added["fee"]), (changes["name"], "$105"))
        portal, _ = self.api("GET", "/bootstrap", cookie=customer)
        self.assertEqual(
            {doc["engagementId"]: doc["documentName"] for doc in portal["documents"] if doc["engagementId"] in {original["id"], added["id"]}},
            {original["id"]: "Original checklist item", added["id"]: "New checklist item"},
        )

    def test_management_and_finance_see_distinct_workspace_areas(self):
        admin_data, admin = self.login()
        for role, email in (("Manager", "role-manager@example.com"), ("Finance Employee", "role-finance@example.com")):
            invite, _ = self.api("POST", "/users", {
                "name": role + " Test", "email": email, "role": role, "assignedClients": "CL-001",
            }, admin, status=201)
            data, cookie = self.api("POST", "/auth/accept", {
                "token": invite["token"], "password": "role-test-password",
            })
            self.assertEqual(data["user"]["permissions"], admin_data["rolePermissions"][role])
            if role == "Manager":
                self.assertEqual(len(data["clients"]), len(admin_data["clients"]))
                self.assertTrue(data["documents"])
                self.api("GET", "/invoices", cookie=cookie, status=403)
            else:
                self.assertEqual([item["id"] for item in data["clients"]], ["CL-001"])
                self.assertTrue(all(item["clientId"] == "CL-001" for item in data["invoices"]))
                self.api("GET", "/tasks", cookie=cookie, status=403)
            self.api("GET", "/users", cookie=cookie, status=403)

    def test_completed_service_can_reopen_one_milestone(self):
        staff, admin = self.login()
        service = next(item for item in staff["engagements"] if item["status"] == "Completed")
        path = f"/engagements/{service['id']}/progress"
        data, _ = self.api("PATCH", path, {"stageId": "delivery", "status": "In Progress"}, admin)
        service = next(item for item in data["engagements"] if item["id"] == service["id"])
        self.assertEqual((service["status"], service["progress"]["percent"]), ("Active", 75))
        data, _ = self.api("PATCH", path, {"stageId": "delivery", "status": "Completed"}, admin)
        service = next(item for item in data["engagements"] if item["id"] == service["id"])
        self.assertEqual((service["status"], service["progress"]["percent"]), ("Completed", 100))

    def test_consultation_converts_existing_lead_and_records_history(self):
        _, admin = self.login()
        data, _ = self.api("POST", "/reservations", {
            "fullName": "Som Smith", "companyName": "Consultation Example", "email": "som@example.com", "phoneNumber": "012 555 123",
        }, status=201)
        reservation = data["reservation"]
        self.assertEqual(reservation["status"], "New")
        path = f"/reservations/{reservation['id']}"
        self.api("PATCH", path, {"status": "Scheduled"}, admin, status=400)
        self.api("PATCH", path, {"status": "Scheduled", "appointmentDate": "2027-01-12"}, admin)
        data, _ = self.api("PATCH", path, {"status": "Converted"}, admin)
        self.assertEqual(data["reservation"]["clientId"], reservation["clientId"])
        bootstrap, _ = self.api("GET", "/bootstrap", cookie=admin)
        self.assertEqual(next(client["status"] for client in bootstrap["clients"] if client["id"] == reservation["clientId"]), "Active")
        history, _ = self.api("GET", "/history", cookie=admin)
        self.assertTrue(any("Converted" in entry["text"] for entry in history["activities"]))


if __name__ == "__main__":
    unittest.main()
