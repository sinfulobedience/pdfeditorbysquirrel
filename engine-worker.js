/* PyMuPDF (WebAssembly) worker. pdf-engine.js starts it from a Blob together with Pyodide,
   and hands it every file in memory: nothing is fetched, so it also works from file://. */
window.SquirrelWorkerMain = function () {
const VIRTUAL = "https://engine.invalid/";
const WHEEL = "pymupdf-1.28.2-cp313-abi3-pyemscripten_2025_0_wasm32.whl";
let files = {};
const realFetch = self.fetch.bind(self);
self.fetch = (input, init) => {
  const url = String((input && input.url) || input);
  if (!url.startsWith(VIRTUAL)) return realFetch(input, init);
  const name = url.slice(VIRTUAL.length);
  const type = name.endsWith(".wasm") ? "application/wasm" : name.endsWith(".json") ? "application/json" : "application/octet-stream";
  return Promise.resolve(files[name]
    ? new Response(files[name], { headers: { "Content-Type": type } })
    : new Response(null, { status: 404 }));
};

const GLUE = `
import sys, json, base64
sys.path.insert(0, "/app")
import pdf_engine, native_text

def fonts_changed():
    pdf_engine._SYSTEM_FONT_INDEX = None
    native_text._NAMES = None

def inspect(body):
    b = json.loads(body)
    return json.dumps(pdf_engine.inspect_pdf_page(base64.b64decode(b["pdf_base64"]), b["page_index"], b["mode"]))

def export(body):
    payload = json.loads(body)
    out = pdf_engine.build_edited_pdf(payload)
    return out, "\\n".join(sorted(payload["_warnings"])[:6])
`;
let py;

function addFont(dir, name, bytes) {
  const folder = dir === "local" ? "/usr/share/fonts/local" : `/usr/share/fonts/truetype/${dir}`;
  py.FS.mkdirTree(folder);
  py.FS.writeFile(`${folder}/${name.replace(/[^\w.() -]/g, "_")}`, bytes);
  py.runPython("fonts_changed()");
}

async function boot(received) {
  files = received;
  py = await loadPyodide({ indexURL: VIRTUAL });
  await py.loadPackage(VIRTUAL + WHEEL);
  py.FS.mkdirTree("/app");
  for (const f of ["pdf_engine.py", "native_text.py"]) py.FS.writeFile(`/app/${f}`, files[f]);
  py.runPython(GLUE);
  files = {};
}

let queue = Promise.resolve(); // one job at a time, in order
self.onmessage = ({ data: m }) => {
  queue = queue.then(async () => {
    try {
      let result = null;
      if (m.op === "init") {
        await boot(m.files);
        result = { version: py.runPython("pdf_engine.get_engine_version()") };
      } else if (m.op === "font") {
        addFont(m.dir || "local", m.name, m.bytes);
      } else if (m.op === "inspect") {
        result = JSON.parse(py.globals.get("inspect")(m.body));
      } else if (m.op === "export") {
        const out = py.globals.get("export")(m.body);
        const [bytes, warnings] = out.toJs();
        out.destroy();
        result = { bytes, warnings };
      }
      self.postMessage({ id: m.id, result });
    } catch (err) {
      const text = String((err && err.message) || err);
      const last = (text.match(/^\w*(?:Error|Exception): .*$/gm) || []).pop(); // Python traceback -> its last line
      self.postMessage({ id: m.id, error: last ? last.replace(/^ValueError: /, "") : text });
    }
  });
};
};
