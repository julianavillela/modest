// Investigação (temporária): abre a página do hospital num navegador e registra
// todas as chamadas de rede, para descobrir de onde vêm médicos e horários.
// Roda no GitHub Actions e grava o relatório em alerta/descoberta/.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const PASTA = 'alerta/descoberta';
const URLS = [
  'https://www.rededorsaoluiz.com.br/encontre-um-medico/hospital/salus-flamengo',
];

await mkdir(PASTA, { recursive: true });
const navegador = await chromium.launch();
const contexto = await navegador.newContext({
  locale: 'pt-BR',
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  viewport: { width: 1366, height: 900 },
});
const pagina = await contexto.newPage();

const chamadas = [];
pagina.on('response', async (resposta) => {
  const pedido = resposta.request();
  const tipo = resposta.headers()['content-type'] || '';
  const item = {
    metodo: pedido.method(),
    url: pedido.url(),
    status: resposta.status(),
    tipo,
    recurso: pedido.resourceType(),
    corpoPedido: pedido.postData()?.slice(0, 2000) || null,
    cabecalhosPedido: Object.fromEntries(
      Object.entries(pedido.headers()).filter(([k]) => !['cookie'].includes(k))
    ),
  };
  if (/json|text\/plain|graphql/.test(tipo) || pedido.resourceType() === 'fetch' || pedido.resourceType() === 'xhr') {
    try {
      item.amostra = (await resposta.text()).slice(0, 6000);
    } catch {}
  }
  chamadas.push(item);
});

for (const [i, url] of URLS.entries()) {
  try {
    await pagina.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  } catch (erro) {
    chamadas.push({ erro: String(erro), url });
  }
  await pagina.waitForTimeout(4000);
  // Rola a página para disparar carregamentos preguiçosos.
  for (let y = 0; y < 6; y++) {
    await pagina.mouse.wheel(0, 1200);
    await pagina.waitForTimeout(800);
  }
  await writeFile(`${PASTA}/pagina-${i}.html`, await pagina.content());
  await writeFile(`${PASTA}/texto-${i}.txt`, await pagina.innerText('body').catch(() => ''));
  await pagina.screenshot({ path: `${PASTA}/tela-${i}.png`, fullPage: true }).catch(() => {});

  // Links e botões que parecem levar ao agendamento.
  const links = await pagina.$$eval('a, button', (els) =>
    els
      .map((e) => ({ tag: e.tagName, texto: (e.innerText || '').trim().slice(0, 80), href: e.getAttribute('href') }))
      .filter((l) => l.texto || l.href)
  );
  await writeFile(`${PASTA}/links-${i}.json`, JSON.stringify(links, null, 2));
}

await writeFile(`${PASTA}/chamadas.json`, JSON.stringify(chamadas, null, 2));
const resumo = chamadas
  .filter((c) => c.recurso === 'fetch' || c.recurso === 'xhr' || c.recurso === 'document' || c.erro)
  .map((c) => c.erro ? `ERRO ${c.url} ${c.erro}` : `${c.status} ${c.metodo} ${c.url}`)
  .join('\n');
await writeFile(`${PASTA}/resumo.txt`, resumo + '\n');
console.log(resumo);
await navegador.close();
