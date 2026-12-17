# Dependências de execução locais
Arquivos de distribuição originais dos pacotes npm, sem alterações. Cada diretório contém a licença distribuída pelo pacote e sua versão no nome; os avisos embutidos nos bundles foram preservados.

| Pacote | Versão | Licença |
| --- | --- | --- |
| pdf-lib | 1.17.1 | MIT |
| pdfjs-dist | 4.10.38 | Apache-2.0 |
| mermaid | 11.17.2 | MIT |
| three | 0.170.0 | MIT |
| sortablejs | 1.15.7 | MIT |

Origem: tarballs publicados no registro npm, obtidos com `npm pack pacote@versão`. Mermaid usa a distribuição autocontida para navegador, evitando os chunks de importação dinâmica; PDF.js usa os dois módulos minificados correspondentes, e Three.js usa o módulo minificado e os carregadores originais necessários.

SHA256SUMS.json fixa os hashes dos arquivos copiados. O build verifica cada hash e falha se o arquivo não estiver na lista explícita. Não há instalação npm no build de produção. Os mapas de depuração não são publicados. Para atualizar, revisar licença, versão, arquivos necessários e hashes no mesmo PR.
