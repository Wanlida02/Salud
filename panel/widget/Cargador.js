// Panel: descarga el widget y lo ejecuta. Sin conexión usa la última copia.
const con = { url: 'DIRECCION_EXEC', token: 'CLAVE', entreno: '' };
if (!Keychain.contains('panel.conexion')) Keychain.set('panel.conexion', JSON.stringify(con));
const fm = FileManager.local();
const ruta = fm.joinPath(fm.documentsDirectory(), 'panel-codigo.js');
try {
  const r = new Request('https://wanlida02.github.io/Salud/panel/widget/Panel.js');
  r.timeoutInterval = 8;
  const [codigo, resto] = (await r.loadString()).split('await principal();');
  if (r.response.statusCode === 200 && resto) fm.writeString(ruta, codigo + 'module.exports = principal;');
} catch (e) {}
await importModule(ruta)();
Script.complete();
