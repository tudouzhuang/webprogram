const http = require("http");
const fs = require("fs");
const path = require("path");

const port = Number(process.argv[2]) || 8765;
const staticRoot = path.resolve(__dirname, "../src/main/resources/static");
const sampleFile = path.resolve(__dirname, "../uploads/98/split_output_6679/20斜楔.xlsx");

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

const previewPage = `<!doctype html>
<html lang="zh"><head><meta charset="utf-8"><title>Luckysheet 优化验证</title>
<style>html,body{height:100%;margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#f5f7fa}.bar{height:48px;display:flex;align-items:center;gap:12px;padding:0 18px;background:#fff;border-bottom:1px solid #dcdfe6;box-sizing:border-box}.status{padding:5px 12px;border-radius:14px;background:#ecf5ff;color:#409eff;font-size:13px}.status.ok{background:#f0f9eb;color:#67c23a}.status.error{background:#fef0f0;color:#f56c6c}iframe{width:100%;height:calc(100% - 48px);border:0;background:#fff}</style>
</head><body><div class="bar"><strong>20斜楔.xlsx</strong><span id="status" class="status">正在解析复杂图形…</span></div><iframe id="viewer" src="/luckysheet-iframe-loader.html"></iframe>
<script>
const viewer=document.getElementById('viewer');const status=document.getElementById('status');
viewer.addEventListener('load',()=>viewer.contentWindow.postMessage({type:'LOAD_SHEET',payload:{fileUrl:'/sample.xlsx',fileName:'20斜楔.xlsx',options:{allowUpdate:false,showtoolbar:true,showsheetbar:true}}},location.origin));
addEventListener('message',(event)=>{if(event.origin!==location.origin||event.source!==viewer.contentWindow||event.data.type!=='LUCKYSHEET_RENDER_FINISHED')return;status.textContent=event.data.message||event.data.status;status.className='status '+(event.data.status==='success'?'ok':'error');});
</script></body></html>`;

http.createServer((request, response) => {
  const pathname = decodeURIComponent(new URL(request.url, `http://${request.headers.host}`).pathname);
  if (pathname === "/") {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(previewPage);
    return;
  }
  const filePath = pathname === "/sample.xlsx"
    ? sampleFile
    : path.resolve(staticRoot, `.${pathname}`);
  if (filePath !== sampleFile && !filePath.startsWith(`${staticRoot}${path.sep}`)) {
    response.writeHead(403).end("Forbidden");
    return;
  }
  fs.createReadStream(filePath)
    .on("error", () => response.writeHead(404).end("Not found"))
    .once("open", () => response.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(filePath).toLowerCase()] || "application/octet-stream",
      "Cache-Control": "no-store",
    }))
    .pipe(response);
}).listen(port, "127.0.0.1", () => {
  console.log(`Luckysheet preview: http://127.0.0.1:${port}`);
});
