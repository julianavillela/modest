# Laboratório MODEST

Ferramentas interativas para as aulas de **Modelos Estocásticos**. Tudo roda no navegador, sem instalar nada.

| Página | O que faz |
|---|---|
| [`index.html`](index.html) | Página inicial com as temáticas |
| [`monte-carlo.html`](monte-carlo.html) | Monte Carlo genérico: variáveis aleatórias, colunas calculadas (fórmulas no estilo do Excel), intervalo de confiança, probabilidade de um evento e número de iterações necessário |
| [`filas.html`](filas.html) | Simulação de eventos discretos: estações em série, vários servidores em paralelo, tabela por cliente, lista de eventos, passo a passo, comparação com a teoria (M/M/c, Erlang B, M/G/1) e replicações |

As duas ferramentas usam o mesmo gerador congruencial linear (a, c, m e semente editáveis) e aceitam colar os números aleatórios do enunciado para conferir resoluções feitas à mão. As tabelas são exportadas para o Excel (.xlsx).

## Publicar no GitHub Pages

1. Crie um repositório no GitHub (por exemplo, `modest`) e envie **todos** os arquivos desta pasta, incluindo a pasta `assets/`.
2. No repositório, abra **Settings → Pages**.
3. Em **Build and deployment**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`, e salve.
4. Em um ou dois minutos o site fica disponível em `https://SEU-USUARIO.github.io/modest/`.

Pelo terminal, a partir desta pasta:

```bash
git init
git add .
git commit -m "Laboratório MODEST"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/modest.git
git push -u origin main
```

## Usar offline

Baixe a pasta inteira e abra `index.html` no navegador. As páginas dependem de `assets/estilo.css` e `assets/nucleo.js`, então mantenha a estrutura de pastas. Sem internet, apenas as fontes trocam para as do sistema.

## Estrutura

```
index.html            página inicial
monte-carlo.html      Monte Carlo
filas.html            filas e simulação de eventos discretos
simulador-filas.html  redireciona o endereço antigo para filas.html
assets/estilo.css     visual compartilhado (tema claro e escuro)
assets/nucleo.js      gerador congruencial, distribuições, estatística, componentes de tela
```

Para criar uma nova página, copie a estrutura de `monte-carlo.html`: ela carrega `assets/nucleo.js` e reaproveita o editor de distribuições, o painel do gerador e o botão "Exportar para o Excel".
