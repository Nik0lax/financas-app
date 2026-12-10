/*
  Meu Controle Financeiro – servidor de sincronização (Google Apps Script)
  Guarda os dados no arquivo "financas-data.json" no seu Google Drive.
  1) Troque a SENHA abaixo por uma senha longa só sua.
  2) Implantar > Nova implantação > Aplicativo da Web
     Executar como: Eu | Quem tem acesso: Qualquer pessoa
  3) Copie a URL (termina em /exec) e cole no app, junto com a senha.
*/
const SENHA = "troque-esta-senha";
const ARQUIVO = "financas-data.json";

function arquivo_() {
  const it = DriveApp.getFilesByName(ARQUIVO);
  if (it.hasNext()) return it.next();
  return DriveApp.createFile(ARQUIVO, JSON.stringify({ v: 1, tx: [], rec: [], del: {}, cats: null, catsU: 0 }), MimeType.PLAIN_TEXT);
}
function ler_() {
  try { return JSON.parse(arquivo_().getBlob().getDataAsString() || "{}"); } catch (e) { return {}; }
}
function resp_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function mesclar_(a, b) {
  a = a || {}; b = b || {};
  const del = Object.assign({}, a.del || {});
  Object.keys(b.del || {}).forEach(function (id) { if (!(del[id] >= b.del[id])) del[id] = b.del[id]; });
  const mapa = {};
  (a.tx || []).concat(b.tx || []).forEach(function (t) {
    const o = mapa[t.id];
    if (!o || (t.u || 0) > (o.u || 0)) mapa[t.id] = t;
  });
  const tx = Object.keys(mapa).map(function (k) { return mapa[k]; })
    .filter(function (t) { return !(del[t.id] !== undefined && del[t.id] >= (t.u || 0)); });
  const mr = {};
  (a.rec || []).concat(b.rec || []).forEach(function (r) {
    const o = mr[r.id];
    if (!o || (r.u || 0) > (o.u || 0)) mr[r.id] = r;
  });
  const rec = Object.keys(mr).map(function (k) { return mr[k]; })
    .filter(function (r) { return !(del[r.id] !== undefined && del[r.id] >= (r.u || 0)); });
  const usaB = (b.catsU || 0) > (a.catsU || 0);
  return { v: 1, tx: tx, rec: rec, del: del, cats: usaB ? b.cats : (a.cats || b.cats || null), catsU: Math.max(a.catsU || 0, b.catsU || 0) };
}
function doGet(e) {
  if (!e || !e.parameter || e.parameter.key !== SENHA) return resp_({ ok: false, error: "auth" });
  return resp_({ ok: true, data: ler_() });
}
function doPost(e) {
  let corpo;
  try { corpo = JSON.parse(e.postData.contents); } catch (err) { return resp_({ ok: false, error: "json" }); }
  if (corpo.key !== SENHA) return resp_({ ok: false, error: "auth" });
  const trava = LockService.getScriptLock();
  trava.waitLock(20000);
  try {
    const mesclado = mesclar_(ler_(), corpo.data);
    arquivo_().setContent(JSON.stringify(mesclado));
    return resp_({ ok: true, data: mesclado });
  } finally {
    trava.releaseLock();
  }
}
