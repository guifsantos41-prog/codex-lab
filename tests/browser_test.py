"""Teste de navegador opcional. Execute com o servidor do ProjectHub em execução."""

import json
import os
import shutil
import unittest

from playwright.sync_api import expect, sync_playwright


BASE = os.environ.get("PROJECTHUB_URL", "http://127.0.0.1:3000").rstrip("/")
CHROMIUM = os.environ.get("CHROMIUM_PATH") or shutil.which("chromium")


class ProjectHubBrowser(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(executable_path=CHROMIUM)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.context = self.browser.new_context(
            locale="pt-BR", timezone_id="America/Sao_Paulo", accept_downloads=True
        )
        self.page = self.context.new_page()
        self.page.set_default_timeout(6000)
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.on("console", lambda message: self.errors.append(message.text)
                     if message.type == "error" else None)
        self.dialog = self.page.get_by_role("dialog")

    def tearDown(self):
        self.context.close()
        self.assertEqual(self.errors, [])

    def visit(self, route="dashboard"):
        self.page.goto(f"{BASE}/#{route}")
        expect(self.page.get_by_role("heading", level=1)).to_be_visible()

    def create_project(self):
        self.page.get_by_role("button", name="Novo projeto").click()
        self.dialog.get_by_label("Nome do projeto").fill("Projeto de teste")
        self.dialog.get_by_label("Categoria").select_option("business")
        self.dialog.get_by_label("Status").select_option("active")
        self.dialog.get_by_label("Prioridade").select_option("urgent")
        self.dialog.get_by_label("Data de início").fill("2027-01-12")
        self.dialog.get_by_label("Prazo").fill("2027-02-10")
        self.dialog.get_by_role("button", name="Salvar projeto").click()
        expect(self.dialog).not_to_be_visible()

    def test_project_task_subtasks_and_cascade(self):
        self.visit()
        self.create_project()
        self.page.get_by_role("link", name="Projetos", exact=True).click()
        self.page.get_by_role("button", name="Projeto de teste", exact=True).click()
        self.page.get_by_role("button", name="Nova tarefa").click()
        self.dialog.get_by_label("Título da tarefa").fill("Publicar proposta")
        self.dialog.get_by_role("button", name="Adicionar subtarefa").click()
        self.dialog.get_by_label("Título da subtarefa").fill("Revisar versão inicial")
        self.dialog.get_by_label("Marcar subtarefa como concluída").check()
        self.dialog.get_by_role("button", name="Salvar tarefa").click()
        expect(self.page.get_by_text("1/1 subtarefas")).to_be_visible()
        self.page.get_by_role("button", name="Publicar proposta", exact=True).click()
        self.dialog.get_by_label("Título da tarefa").fill("Publicar proposta final")
        self.dialog.get_by_label("Prioridade").select_option("high")
        self.dialog.get_by_role("button", name="Remover subtarefa").click()
        self.dialog.get_by_role("button", name="Salvar tarefa").click()
        expect(self.dialog).not_to_be_visible()
        self.page.reload()
        expect(self.page.get_by_role("button", name="Publicar proposta final", exact=True)).to_be_visible()
        self.page.get_by_role("link", name="Projetos", exact=True).click()
        card = self.page.locator(".project-card").filter(has_text="Projeto de teste")
        card.get_by_role("button", name="Editar", exact=True).click()
        self.dialog.get_by_label("Nome do projeto").fill("Projeto revisado")
        self.dialog.get_by_role("button", name="Salvar projeto").click()
        card = self.page.locator(".project-card").filter(has_text="Projeto revisado")
        card.get_by_role("button", name="Editar", exact=True).click()
        self.dialog.get_by_role("button", name="Excluir", exact=True).click()
        expect(self.dialog.get_by_text("também remove 1 tarefa vinculada", exact=False)).to_be_visible()
        self.dialog.get_by_role("button", name="Excluir", exact=True).click()
        self.page.get_by_role("link", name="Tarefas", exact=True).click()
        expect(self.page.get_by_role("button", name="Publicar proposta final", exact=True)).to_have_count(0)
        self.page.get_by_role("link", name="Atividades", exact=True).click()
        expect(self.page.get_by_text("Projeto excluído: Projeto revisado")).to_be_visible()

    def test_kanban_drag_and_keyboard_select(self):
        self.visit("kanban")
        card = self.page.locator("article.task-card").filter(has_text="Revisar versão mobile")
        review = self.page.locator('[data-column="review"]')
        card.drag_to(review.locator(".column-header"))
        expect(review.get_by_role("button", name="Revisar versão mobile", exact=True)).to_be_visible()
        selector = review.get_by_label("Mover Revisar versão mobile")
        selector.focus()
        selector.press("End")
        done = self.page.locator('[data-column="done"]')
        expect(done.get_by_role("button", name="Revisar versão mobile", exact=True)).to_be_visible()
        self.page.get_by_role("link", name="Atividades", exact=True).click()
        expect(self.page.get_by_text("Revisar versão mobile → Concluída")).to_be_visible()

    def test_backup_validation_and_restoration(self):
        self.visit("data")
        with self.page.expect_download() as download:
            self.page.get_by_role("button", name="Exportar JSON").click()
        with open(download.value.path(), encoding="utf-8") as file:
            data = json.load(file)
        self.assertEqual(data["version"], 1)
        self.assertEqual(len(data["projects"]), 4)
        file_input = self.page.locator("#backup-file")
        file_input.set_input_files({"name": "inválido.json", "mimeType": "application/json", "buffer": b"{"})
        expect(self.page.get_by_role("status")).to_have_text("O arquivo não contém JSON válido.")
        self.page.get_by_role("button", name="Limpar dados locais").click()
        self.dialog.get_by_role("button", name="Limpar dados", exact=True).click()
        self.page.get_by_role("link", name="Projetos", exact=True).click()
        expect(self.page.get_by_text("Nenhum projeto encontrado")).to_be_visible()
        self.page.get_by_role("link", name="Dados e backup").click()
        data["theme"] = "dark"
        data["projects"][0]["title"] = "<b>Texto importado</b>"
        file_input.set_input_files({"name": "backup.json", "mimeType": "application/json",
                                    "buffer": json.dumps(data).encode()})
        expect(self.dialog.get_by_role("heading", name="Importar backup")).to_be_visible()
        self.dialog.get_by_role("button", name="Importar e substituir").click()
        expect(self.page.locator("html")).to_have_attribute("data-theme", "dark")
        self.page.get_by_role("link", name="Projetos", exact=True).click()
        expect(self.page.get_by_role("button", name="<b>Texto importado</b>", exact=True)).to_be_visible()
        self.page.reload()
        expect(self.page.locator("html")).to_have_attribute("data-theme", "dark")

    def test_roadmap_month_selection_and_global_search(self):
        self.visit()
        self.create_project()
        self.page.get_by_role("link", name="Roadmap").click()
        month = self.page.get_by_label("Primeiro mês do roadmap")
        month.fill("2027-01")
        selected = self.page.get_by_role("combobox", name="Projeto", exact=True)
        selected.select_option(label="Projeto de teste")
        row = self.page.get_by_role("row").filter(has_text="Projeto de teste")
        expect(row.get_by_text("Programado")).to_have_count(2)
        self.page.keyboard.press("Control+k")
        self.dialog.get_by_role("searchbox").fill("financeiro")
        self.dialog.get_by_role("button", name="Aplicativo Financeiro").click()
        expect(self.dialog.get_by_label("Nome do projeto")).to_have_value("Aplicativo Financeiro")
        self.page.keyboard.press("Escape")
        expect(self.dialog).not_to_be_visible()

    def test_mobile_navigation_and_no_page_overflow(self):
        self.page.set_viewport_size({"width": 375, "height": 790})
        self.visit()
        expect(self.page.get_by_role("heading", name="Visão geral")).to_be_visible()
        for label in ("Kanban", "Roadmap", "Tarefas", "Dados e backup"):
            self.page.get_by_role("button", name="Abrir menu").click()
            self.page.get_by_role("link", name=label, exact=True).click()
            expect(self.page.get_by_role("heading", name=label, exact=True)).to_be_visible()
            self.assertTrue(self.page.evaluate(
                "document.documentElement.scrollWidth === window.innerWidth"
            ), label)
        self.page.get_by_role("button", name="Abrir menu").click()
        self.page.get_by_role("button", name="Tema escuro").click()
        expect(self.page.locator("html")).to_have_attribute("data-theme", "dark")


    def download_backup(self):
        with self.page.expect_download() as download:
            self.page.get_by_role("button", name="Exportar JSON").click()
        with open(download.value.path(), "rb") as file:
            return file.read()

    def upload_backup(self, raw):
        self.page.locator("#backup-file").set_input_files(
            {"name": "backup.json", "mimeType": "application/json", "buffer": raw}
        )

    def confirm_backup(self):
        self.dialog.get_by_role("button", name="Importar e substituir").click()
        expect(self.dialog).not_to_be_visible()

    def test_unreadable_snapshot_keeps_original_and_requires_replacement(self):
        self.visit("data")
        original = '{"version":99,"projects":[{"title":"Projeto original"}]}'
        self.page.evaluate("(raw) => localStorage.setItem('projecthub.v1', raw)", original)
        self.page.reload()
        expect(self.page.get_by_role("alert")).to_contain_text("dados locais")
        theme = self.page.locator('[data-action="theme"]')
        if theme.is_enabled():
            theme.click()
        self.assertEqual(self.page.evaluate("localStorage.getItem('projecthub.v1')"), original)
        with self.page.expect_download() as download:
            self.page.get_by_role("button", name="Baixar dados originais").click()
        with open(download.value.path(), "rb") as file:
            self.assertEqual(file.read(), original.encode())
        self.upload_backup(backup_bytes(backup_fixture()))
        expect(self.dialog.get_by_text("dados ilegíveis", exact=False)).to_be_visible()
        self.dialog.get_by_role("button", name="Cancelar").click()
        self.assertEqual(self.page.evaluate("localStorage.getItem('projecthub.v1')"), original)
        self.upload_backup(backup_bytes(backup_fixture()))
        self.confirm_backup()
        self.assertEqual(json.loads(self.download_backup())["projects"][0]["title"], "Projeto de auditoria")
        self.page.reload()
        expect(self.page.get_by_role("alert")).to_have_count(0)

    def test_exported_backup_round_trips_at_the_byte_limit(self):
        self.visit("data")
        limit = 5 * 1024 * 1024
        initial = backup_filled_to_bytes(limit)
        self.assertEqual(len(initial), limit)
        self.upload_backup(initial + b" ")
        expect(self.page.get_by_role("status")).to_contain_text("excede")
        expect(self.dialog).not_to_be_visible()
        self.upload_backup(initial)
        expect(self.dialog.get_by_role("heading", name="Importar backup")).to_be_visible()
        self.confirm_backup()
        exported = self.download_backup()
        self.assertEqual(len(exported), limit)
        self.page.get_by_role("button", name="Limpar dados locais").click()
        self.dialog.get_by_role("button", name="Limpar dados", exact=True).click()
        expect(self.dialog).not_to_be_visible()
        self.upload_backup(exported)
        self.confirm_backup()
        self.assertEqual(self.download_backup(), exported)

    def test_previously_exported_near_limit_backup_can_be_restored(self):
        self.visit("data")
        self.upload_backup(backup_filled_to_bytes(5_242_675))
        self.confirm_backup()
        exported = self.download_backup()
        self.assertLess(len(exported), 5 * 1024 * 1024)
        self.page.get_by_role("button", name="Limpar dados locais").click()
        self.dialog.get_by_role("button", name="Limpar dados", exact=True).click()
        expect(self.dialog).not_to_be_visible()
        self.upload_backup(exported)
        expect(self.dialog.get_by_role("heading", name="Importar backup")).to_be_visible()
        self.confirm_backup()
        self.assertEqual(self.download_backup(), exported)

    def test_import_preserves_every_history_entry_and_logs_restoration(self):
        self.visit("data")
        data = backup_fixture()
        data["activities"] = [
            {"id": f"event-{i:03}", "type": "create", "text": f"Evento original {i}",
             "time": "2026-12-06T12:00:00.000Z"}
            for i in range(500)
        ]
        self.upload_backup(backup_bytes(data))
        self.confirm_backup()
        self.page.reload()
        self.assertEqual(json.loads(self.download_backup())["activities"], data["activities"])
        self.page.get_by_role("link", name="Atividades", exact=True).click()
        expect(self.page.get_by_text("Evento original 499", exact=True)).to_be_visible()
        expect(self.page.get_by_text("Backup do ProjectHub importado", exact=True)).to_be_visible()

    def test_mobile_menu_accessible_state_survives_keyboard_theme_change(self):
        self.page.set_viewport_size({"width": 320, "height": 760})
        self.visit()
        sidebar = self.page.locator("#sidebar")
        menu = self.page.locator('[data-action="menu"]')
        self.page.get_by_role("button", name="Abrir menu").press("Enter")
        expect(sidebar).to_be_visible()
        expect(menu).to_have_attribute("aria-expanded", "true")
        self.page.get_by_role("button", name="Tema escuro").press("Space")
        expect(self.page.locator("html")).to_have_attribute("data-theme", "dark")
        expect(sidebar).to_be_visible()
        expect(menu).to_have_accessible_name("Fechar menu")
        expect(menu).to_have_attribute("aria-expanded", "true")
        self.page.keyboard.press("Escape")
        expect(sidebar).not_to_be_visible()
        expect(menu).to_be_focused()
        expect(menu).to_have_attribute("aria-expanded", "false")
        expect(menu).to_have_accessible_name("Abrir menu")
        menu.press("Space")
        expect(sidebar).to_be_visible()
        expect(menu).to_have_accessible_name("Fechar menu")
        self.page.get_by_role("link", name="Projetos", exact=True).press("Enter")
        expect(sidebar).not_to_be_visible()
        expect(menu).to_have_attribute("aria-expanded", "false")

    def test_invalid_utf8_is_rejected_without_touching_saved_state(self):
        self.visit()
        self.create_project()
        self.page.get_by_role("link", name="Dados e backup").click()
        before = self.download_backup()
        malformed = backup_bytes(backup_fixture()).replace(b"auditoria", b"audit\xffria")
        self.upload_backup(malformed)
        expect(self.page.get_by_role("status")).to_contain_text("UTF-8")
        expect(self.dialog).not_to_be_visible()
        self.page.reload()
        self.assertEqual(self.download_backup(), before)

    def test_concurrent_tab_writes_commit_only_one_revision(self):
        self.visit()
        other = self.context.new_page()
        other.goto(BASE)
        for page, title in ((self.page, "Edição A"), (other, "Edição B")):
            page.get_by_role("button", name="Novo projeto").click()
            page.get_by_role("dialog").get_by_label("Nome do projeto").fill(title)

        # Keep a real IndexedDB writer active while both tabs queue their own write transactions.
        self.page.evaluate("""() => new Promise((resolve, reject) => {
          const request = indexedDB.open('projecthub', 1);
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const db = request.result;
            const tx = db.transaction('workspace', 'readwrite');
            tx.oncomplete = () => db.close();
            const store = tx.objectStore('workspace');
            window.releaseWriter = false;
            const expires = Date.now() + 10000;
            function keepOpen() {
              const read = store.get('snapshot');
              read.onsuccess = () => {
                if (!window.releaseWriter && Date.now() < expires) keepOpen();
                resolve();
              };
            }
            keepOpen();
          };
        })""")
        for page in (self.page, other):
            page.evaluate("""() => {
              const transaction = IDBDatabase.prototype.transaction;
              IDBDatabase.prototype.transaction = function (stores, mode, ...options) {
                const result = transaction.call(this, stores, mode, ...options);
                if (stores === 'workspace' && mode === 'readwrite') window.queuedWrite = true;
                return result;
              };
              document.querySelector('#record-form button[type=submit]').click();
            }""")
            page.wait_for_function("window.queuedWrite === true")
            expect(page.get_by_role("dialog")).to_be_visible()
        self.page.evaluate("window.releaseWriter = true")

        expect(self.dialog).not_to_be_visible()
        other_dialog = other.get_by_role("dialog")
        expect(other_dialog.get_by_role("alert")).to_contain_text("outra aba")
        self.page.reload()
        self.page.get_by_role("link", name="Projetos", exact=True).click()
        expect(self.page.get_by_role("button", name="Edição A", exact=True)).to_be_visible()
        expect(self.page.get_by_role("button", name="Edição B", exact=True)).to_have_count(0)

    def test_existing_indexeddb_snapshot_is_recoverable_without_reencoding(self):
        self.visit()
        self.create_project()
        original = "Versão futura: " + chr(0xD800)
        self.page.evaluate("""async () => {
          const { indexedRepository } = await import('/src/storage.js');
          await indexedRepository(indexedDB).update(current => ({
            ...current, raw: 'Versão futura: ' + String.fromCharCode(0xd800)
          }));
        }""")
        self.page.reload()
        expect(self.page.get_by_role("alert")).to_contain_text("modo de recuperação")
        expect(self.page.locator('[data-action="theme"]')).to_be_disabled()
        with self.page.expect_download() as download:
            self.page.get_by_role("button", name="Baixar dados originais").click()
        self.assertTrue(download.value.suggested_filename.endswith(".utf16le"))
        with open(download.value.path(), "rb") as file:
            self.assertEqual(file.read(), original.encode("utf-16le", errors="surrogatepass"))
        self.page.get_by_role("button", name="Tentar ler novamente").click()
        expect(self.page.get_by_role("alert")).to_contain_text("modo de recuperação")
        self.assertTrue(self.page.evaluate("""async () => {
          const { indexedRepository } = await import('/src/storage.js');
          const saved = await indexedRepository(indexedDB).read();
          return saved.raw === 'Versão futura: ' + String.fromCharCode(0xd800);
        }"""))

    def test_http_security_headers_and_static_file_boundary(self):
        response = self.context.request.head(BASE + "/")
        self.assertEqual(response.status, 200)
        self.assertIn("script-src 'self'", response.headers["content-security-policy"])
        self.assertEqual(response.headers["x-content-type-options"], "nosniff")
        self.assertEqual(response.headers["referrer-policy"], "no-referrer")
        self.assertEqual(response.headers["cache-control"], "no-store")
        self.assertEqual(self.context.request.post(BASE + "/").status, 405)
        self.assertEqual(self.context.request.get(BASE + "/README.md").status, 404)



def backup_fixture():
    return {
        "version": 1,
        "projects": [
            {"id": "audit", "title": "Projeto de auditoria", "description": "", "status": "active",
             "priority": "medium", "type": "business", "color": "blue", "start": "", "due": ""}
        ],
        "tasks": [], "activities": [], "theme": "light",
    }


def backup_bytes(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()


def backup_filled_to_bytes(size):
    data = backup_fixture()
    data["tasks"] = [
        {"id": f"t-{i:04}", "projectId": "audit", "title": "Tarefa", "description": "",
         "status": "todo", "priority": "low", "start": "", "due": "", "subtasks": []}
        for i in range(4200)
    ]
    remaining = size - len(backup_bytes(data))
    for item in data["tasks"]:
        count = min(1000, remaining // 2)
        remaining -= count * 2
        item["description"] = "á" * count
        if remaining == 1 and count < 1000:
            item["description"] += "x"
            remaining -= 1
        if not remaining:
            break
    assert remaining == 0
    return backup_bytes(data)


if __name__ == "__main__":
    unittest.main()
