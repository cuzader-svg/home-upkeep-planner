// Local stand-in for Vercel: serves the pages (with clean URLs) and /api/plan.
import http from "node:http"; import fs from "node:fs";
import handler from "./api/plan.js";
const PAGES = { "/": "index.html", "/app": "app.html", "/planner": "planner.html" };
http.createServer(async (req, res) => {
  const path = req.url.split("?")[0];
  if (path === "/api/plan") {
    let b = ""; for await (const c of req) b += c;
    req.body = b; res.status = (s) => { res.statusCode = s; return res; };
    res.json = (o) => { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(o)); };
    return handler(req, res);
  }
  const file = PAGES[path] || PAGES[path.replace(/\.html$/, "")];
  if (!file) { res.statusCode = 404; return res.end("Not found"); }
  res.setHeader("Content-Type", "text/html; charset=utf-8"); res.end(fs.readFileSync(file));
}).listen(process.env.PORT || 3005, () => console.log("dev on", process.env.PORT || 3005));
