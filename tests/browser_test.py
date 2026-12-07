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


if __name__ == "__main__":
    unittest.main()
