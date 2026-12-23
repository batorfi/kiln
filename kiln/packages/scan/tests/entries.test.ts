// r43 T044 (FR-030): what enters each program, by the frameworks of the contract's table; what only looks like it is not listed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readStructure } from "#scan/structure.ts";
import { withSource } from "#scan/source.ts";
import { withRepo, type Files } from "./support/repo.ts";

async function entries(files: Files): Promise<string[]> {
  let out: string[] = [];
  await withRepo(files, async (dir) => { out = (await withSource(dir, {}, (s) => readStructure(s, s.entries))).entries.map((e) => `${e.kind} ${e.name} > ${e.handler ?? "(in place)"} @ ${e.file}:${e.line}${e.endLine === e.line ? "" : `-${e.endLine}`}${e.handlerFile ? ` in ${e.handlerFile}` : ""}`); });
  return out;
}
const check = async (files: Files, want: string[]): Promise<void> => assert.deepEqual((await entries(files)).sort(), [...want].sort());

test("Python: FastAPI, Flask, Django, Celery, APScheduler, signals, scripts", () => check({
  "pyproject.toml": '[project]\nname = "shop"\n[project.scripts]\nshop = "shop.cli:main"\n',
  "shop/__init__.py": "", "shop/__main__.py": "from shop.cli import main\nmain()\n",
  "shop/cli.py": 'def main():\n    pass\n\n\nif __name__ == "__main__":\n    main()\n',
  "shop/api.py": 'from fastapi import APIRouter\nrouter = APIRouter()\n\n\n@router.get("/orders/{id}")\nasync def show(id):\n    return cache.get("/x")\n\n\n@router.post(\n    "/orders",\n    status_code=201,\n)\n@audited\ndef create(o):\n    pass\n# @router.get("/no")\n',
  "shop/web.py": 'from flask import Flask\napp = Flask(__name__)\n@app.route("/pay", methods=["GET", "POST"])\ndef pay():\n    pass\n',
  "shop/urls.py": 'from django.urls import include, path\nfrom . import views\nurlpatterns = [\n    path("basket/", views.basket),\n    path("item/<int:id>/", views.ItemView.as_view(), name="item"),\n    path("api/", include("shop.api")),\n]\n',
  "shop/jobs.py": 'from celery import Celery, shared_task\nfrom apscheduler.schedulers.background import BackgroundScheduler\nfrom django.db.models.signals import post_save\nfrom django.dispatch import receiver\napp = Celery()\ns = BackgroundScheduler()\n\n@shared_task\ndef mail():\n    pass\n\n@app.task(name="orders.sweep")\ndef sweep():\n    pass\n\ns.add_job(sweep, "interval", hours=1)\n\n@receiver(post_save, sender=Order)\ndef saved(sender, **kw):\n    pass\n\npost_save.connect(saved)\n',
  "tests/test_api.py": 'from fastapi import FastAPI\napp = FastAPI()\n@app.get("/only-a-test")\ndef x(): pass\n',
}, [
  "command shop > main @ pyproject.toml:4 in shop/cli.py", "command python -m shop > (in place) @ shop/__main__.py:1-2", "command python shop/cli.py > (in place) @ shop/cli.py:5-6",
  "http GET /orders/{id} > show @ shop/api.py:5", "http POST /orders > create @ shop/api.py:10-13", "http GET, POST /pay > pay @ shop/web.py:3",
  "http /basket/ > views.basket @ shop/urls.py:4", "http /item/<int:id>/ > views.ItemView @ shop/urls.py:5",
  "job mail > mail @ shop/jobs.py:8", "job orders.sweep > sweep @ shop/jobs.py:12", "job sweep > sweep @ shop/jobs.py:16", "event post_save > saved @ shop/jobs.py:18", "event post_save > saved @ shop/jobs.py:22",
]));

test("Rust: axum, actix-web, binaries", () => check({
  "Cargo.toml": '[package]\nname = "shop"\nversion = "0.1.0"\n[[bin]]\nname = "tool"\npath = "src/tool.rs"\n',
  "src/main.rs": 'use axum::{routing::get, Router};\nfn main() {\n    let app = Router::new()\n        .route("/orders", get(list).post(orders::create))\n        .route("/up", get(|| async { "ok" }));\n}\nasync fn list() {}\n',
  "src/tool.rs": "fn main() {}\n", "src/bin/sweep.rs": "fn main() {}\n",
  "src/web.rs": 'use actix_web::{get, web, App};\n#[get("/items/{id}")]\nasync fn item() {}\npub fn routes(cfg: &mut web::ServiceConfig) {\n    cfg.route("/pay", web::post().to(pay));\n    cfg.service(web::resource("/basket").route(web::get().to(basket)));\n    map.get("/no");\n}\n',
}, [
  "command shop > main @ src/main.rs:2", "command tool > main @ src/tool.rs:1", "command sweep > main @ src/bin/sweep.rs:1",
  "http GET /orders > list @ src/main.rs:4", "http POST /orders > orders::create @ src/main.rs:4", "http GET /up > (in place) @ src/main.rs:5",
  "http GET /items/{id} > item @ src/web.rs:2", "http POST /pay > pay @ src/web.rs:5", "http GET /basket > basket @ src/web.rs:6",
]));

test("C#: ASP.NET, minimal APIs, hosted services, Hangfire, MediatR, MassTransit, Main", () => check({
  "Shop/Shop.csproj": '<Project Sdk="Microsoft.NET.Sdk.Web"></Project>\n',
  "Shop/Program.cs": 'var app = builder.Build();\napp.MapGet("/up", () => "ok");\napp.MapPost("/pay", Payments.Pay);\nRecurringJob.AddOrUpdate<Sweeper>("sweep", x => x.Run(), Cron.Daily);\napp.Run();\n',
  "Shop/OrdersController.cs": 'namespace Shop;\n\n[ApiController]\n[Route("api/[controller]")]\npublic class OrdersController : ControllerBase\n{\n    [HttpGet("{id}")]\n    public IActionResult Show(int id)\n    {\n        return Ok(id);\n    }\n\n    [HttpPost]\n    public IActionResult Create(Order o)\n    {\n        return Ok(o);\n    }\n}\n',
  "Shop/Work.cs": "namespace Shop;\npublic class Mailer : BackgroundService\n{\n    protected override async Task ExecuteAsync(CancellationToken t) { }\n}\npublic class OnPaid : INotificationHandler<OrderPaid>\n{\n    public Task Handle(OrderPaid n, CancellationToken t) { return Task.CompletedTask; }\n}\npublic class Shipped : IConsumer<OrderShipped>\n{\n    public Task Consume(ConsumeContext<OrderShipped> c) { return Task.CompletedTask; }\n}\n",
  "Tool/Tool.csproj": "<Project></Project>\n", "Tool/Start.cs": "class Start\n{\n    static void Main(string[] args)\n    {\n    }\n}\n",
}, [
  "command Shop/Program.cs > (in place) @ Shop/Program.cs:1-5", "command Tool/Start.cs > Main @ Tool/Start.cs:3",
  "http GET /up > (in place) @ Shop/Program.cs:2", "http POST /pay > Payments.Pay @ Shop/Program.cs:3", "job sweep > Sweeper.Run @ Shop/Program.cs:4",
  "http GET /api/Orders/{id} > Show @ Shop/OrdersController.cs:7", "http POST /api/Orders > Create @ Shop/OrdersController.cs:13",
  "job Mailer > Mailer.ExecuteAsync @ Shop/Work.cs:2", "event OrderPaid > OnPaid.Handle @ Shop/Work.cs:6", "event OrderShipped > Shipped.Consume @ Shop/Work.cs:10",
]));

test("Go: net/http, chi, Gin, Echo, cron, main", () => check({
  "go.mod": "module example.com/shop\n\ngo 1.22\n",
  "cmd/shop/main.go": 'package main\n\nimport (\n\t"net/http"\n\t"github.com/robfig/cron/v3"\n)\n\nfunc main() {\n\thttp.HandleFunc("/up", up)\n\tmux.HandleFunc("GET /orders/{id}", orders.Show)\n\tmux.Handle("/files/", http.HandlerFunc(files))\n\tc.AddFunc("@daily", sweep)\n\thttp.Post("https://example.com/x", "text/plain", nil)\n}\n',
  "chi/r.go": 'package chi\n\nimport "github.com/go-chi/chi/v5"\n\nfunc Routes(r chi.Router) {\n\tr.Get("/a", listA)\n\tr.Post("/a", func(w http.ResponseWriter, q *http.Request) {\n\t\tsave()\n\t})\n}\n',
  "gin/r.go": 'package gin\n\nimport "github.com/gin-gonic/gin"\n\nfunc Routes(r *gin.Engine) {\n\tr.GET("/b", auth, listB)\n}\n',
  "echo/r.go": 'package echo\n\nimport "github.com/labstack/echo/v4"\n\nfunc Routes(e *echo.Echo) {\n\te.GET("/c", listC, auth)\n}\n',
}, [
  "command cmd/shop > main @ cmd/shop/main.go:8", "http /up > up @ cmd/shop/main.go:9", "http GET /orders/{id} > orders.Show @ cmd/shop/main.go:10", "http /files/ > files @ cmd/shop/main.go:11", "job sweep > sweep @ cmd/shop/main.go:12",
  "http GET /a > listA @ chi/r.go:6", "http POST /a > (in place) @ chi/r.go:7-9", "http GET /b > listB @ gin/r.go:6", "http GET /c > listC @ echo/r.go:6",
]));

test("TypeScript and JavaScript: Express, Fastify, NestJS, node-cron, listeners, bin", () => check({
  "package.json": '{ "name": "shop",\n  "bin": { "shop": "./bin/shop.js" } }\n', "bin/shop.js": "run();\n", "tools/sweep.mjs": "#!/usr/bin/env node\nrun();\n",
  "src/app.js": 'import express from "express";\nimport cron from "node-cron";\nconst app = express();\napp.get("/orders/:id", auth, orders.show);\napp.post("/orders", async (req, res) => {\n  res.send(1);\n});\napp.set("port", 1);\naxios.get("/not-here", () => 1);\napp.get("env");\nrouter.route("/basket").get(list).post(add);\ncron.schedule("0 * * * *", sweep);\nbus.on("order.paid", onPaid);\nbus.on(name, other);\n// app.get("/no", no);\n',
  "src/f.ts": 'import Fastify from "fastify";\nconst f = Fastify();\nf.get("/up", async () => "ok");\nf.route({ method: "PUT", url: "/pay", handler: pay });\n',
  "src/orders.controller.ts": 'import { Controller, Get } from "@nestjs/common";\nimport { Cron } from "@nestjs/schedule";\nimport { OnEvent } from "@nestjs/event-emitter";\n\n@Controller("orders")\nexport class OrdersController {\n  @Get(":id")\n  show(id: string) {\n    return id;\n  }\n\n  @Cron("0 0 * * *")\n  nightly() {\n    return 1;\n  }\n\n  @OnEvent("order.sent")\n  sent(e: string) {\n    return e;\n  }\n}\n',
  "src/app.test.js": 'import express from "express";\nconst app = express();\napp.get("/only-a-test", x);\n',
}, [
  "command shop > (in place) @ package.json:2 in bin/shop.js", "command tools/sweep.mjs > (in place) @ tools/sweep.mjs:1-2",
  "http GET /orders/:id > orders.show @ src/app.js:4", "http POST /orders > (in place) @ src/app.js:5-7", "http GET /basket > list @ src/app.js:11", "http POST /basket > add @ src/app.js:11", "job sweep > sweep @ src/app.js:12", "event order.paid > onPaid @ src/app.js:13",
  "http GET /up > (in place) @ src/f.ts:3", "http PUT /pay > pay @ src/f.ts:4",
  "http GET /orders/:id > show @ src/orders.controller.ts:7", "job nightly > nightly @ src/orders.controller.ts:12", "event order.sent > sent @ src/orders.controller.ts:17",
]));

test("strange text neither stops it nor takes long, and a secret in a name is withheld", async () => {
  const began = Date.now();
  await entries({ "a.py": `import apscheduler\n${"@x.get(".repeat(3000)}\n${"s.add_job(".repeat(3000)}`, "b.js": `import express from "express";\n${'app.get("/a", ('.repeat(3000)}`, "c.rs": `${".route(\"/a\", get(".repeat(3000)}`, "d.cs": `${"[HttpGet(".repeat(3000)}class A : ${"B<".repeat(3000)}` });
  assert.ok(Date.now() - began < 20_000, `${Date.now() - began} ms`);
  const [e] = await entries({ "a.js": 'import express from "express";\nconst app = express();\napp.get("/x?token=ghp_abcdefghijklmnopqrstuvwxyz0123456789", x);\n' });
  assert.ok(!e.includes("ghp_"), e);
});
