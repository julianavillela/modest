// Investigação (temporária): abre o fluxo de marcação de consulta num navegador
// e registra as chamadas à API e ao WebSocket de horários.
// Roda no GitHub Actions e grava o relatório em alerta/descoberta/.
import { chromium } from 'playwright';
import { mkdir, writeFile, rm } from 'node:fs/promises';

const PASTA = 'alerta/descoberta';
const URL_MARCAR = 'https://www.rededorsaoluiz.com.br/paciente/marcar-consulta/?medicom=104971';

await rm(PASTA, { recursive: true, force: true });
await mkdir(PASTA, { recursive: true });
const navegador = await chromium.launch();
const contexto = await navegador.newContext({
  locale: 'pt-BR',
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  viewport: { width: 1366, height: 900 },
});
const pagina = await contexto.newPage();

const interessa = (url) => /rededor|rededorlabs|algolia/.test(url) && !/\.(js|css|png|jpg|svg|webp|woff2?)(\?|$)/.test(url);
const chamadas = [];
pagina.on('response', async (resposta) => {
  const pedido = resposta.request();
  if (!interessa(pedido.url())) return;
  const item = {
    metodo: pedido.method(),
    url: pedido.url(),
    status: resposta.status(),
    corpoPedido: pedido.postData()?.slice(0, 3000) || null,
    cabecalhosPedido: Object.fromEntries(
      Object.entries(pedido.headers()).filter(([k]) => !/cookie|^sec-|user-agent/.test(k))
    ),
  };
  try { item.amostra = (await resposta.text()).slice(0, 20000); } catch {}
  chamadas.push(item);
});

const mensagensWs = [];
pagina.on('websocket', (ws) => {
  mensagensWs.push({ evento: 'abriu', url: ws.url() });
  ws.on('framesent', (f) => mensagensWs.push({ evento: 'enviou', dado: String(f.payload).slice(0, 5000) }));
  ws.on('framereceived', (f) => mensagensWs.push({ evento: 'recebeu', dado: String(f.payload).slice(0, 20000) }));
  ws.on('close', () => mensagensWs.push({ evento: 'fechou' }));
});

let passo = 0;
async function registrar(nome) {
  passo++;
  await pagina.waitForTimeout(3000);
  await pagina.screenshot({ path: `${PASTA}/${passo}-${nome}.png`, fullPage: true }).catch(() => {});
  const texto = await pagina.innerText('body').catch(() => '');
  await writeFile(`${PASTA}/${passo}-${nome}.txt`, `URL: ${pagina.url()}\n\n${texto}`);
  const clicaveis = await pagina
    .$$eval('a, button, [role=button], input, select, label', (els) =>
      els.map((e) => `${e.tagName} | ${(e.innerText || e.getAttribute('placeholder') || e.getAttribute('aria-label') || '').trim().slice(0, 60)} | ${e.getAttribute('href') || e.getAttribute('name') || ''}`)
    )
    .catch(() => []);
  await writeFile(`${PASTA}/${passo}-${nome}-clicaveis.txt`, clicaveis.join('\n'));
}

// Tenta clicar num elemento pelo texto; devolve true se conseguiu.
async function clicarTexto(regex) {
  const alvo = pagina.getByText(regex).first();
  if (await alvo.isVisible().catch(() => false)) {
    await alvo.click().catch(() => {});
    return true;
  }
  return false;
}

try {
  await pagina.goto(URL_MARCAR, { waitUntil: 'networkidle', timeout: 60000 });
} catch (erro) {
  chamadas.push({ erro: String(erro) });
}
await registrar('inicio');

// Passo a passo: escolhe a especialidade no menu do modal, continua, e depois
// tenta avançar pelas telas seguintes registrando cada uma. Não preenche dados pessoais.
async function clicar(localizador, nome) {
  if (await localizador.first().isVisible().catch(() => false)) {
    await localizador.first().click().catch(() => {});
    await registrar(nome);
    return true;
  }
  return false;
}
await clicar(pagina.getByText(/Selecione a especialidade/i), 'abriu-menu');
await clicar(pagina.getByText(/Ortopedia de Ombro/i), 'escolheu-especialidade');
await clicar(pagina.getByText(/CONTINUE O AGENDAMENTO/i), 'continuou');
// Fecha avisos de login ("Agora não", "X") se aparecerem.
await clicar(pagina.getByText(/^Agora não$/i), 'fechou-aviso');
for (let rodada = 0; rodada < 6; rodada++) {
  const opcoes = [
    pagina.getByText(/^PRESENCIAL$/),
    pagina.getByText(/sem login|continuar sem|não tenho cadastro|seguir sem/i),
    pagina.getByText(/^particular$/i),
    pagina.getByText(/ver horários|horários disponíveis|ver agenda/i),
    pagina.getByRole('button', { name: /continuar|avançar|próximo|prosseguir|continue/i }),
  ];
  let avancou = false;
  for (const op of opcoes) {
    if (await clicar(op, `rodada${rodada}`)) { avancou = true; break; }
  }
  if (!avancou) break;
}
await registrar('final');

await writeFile(`${PASTA}/chamadas.json`, JSON.stringify(chamadas, null, 2));
await writeFile(`${PASTA}/websocket.json`, JSON.stringify(mensagensWs, null, 2));
const resumo = chamadas.map((c) => (c.erro ? `ERRO ${c.erro}` : `${c.status} ${c.metodo} ${c.url}`));
resumo.push(...mensagensWs.filter((m) => m.evento === 'abriu').map((m) => `WS ${m.url}`));
await writeFile(`${PASTA}/resumo.txt`, resumo.join('\n') + '\n');
console.log(`${chamadas.length} chamadas, ${mensagensWs.length} eventos de WebSocket, ${passo} telas`);
await navegador.close();
