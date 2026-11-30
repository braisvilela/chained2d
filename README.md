# Chained2D 0.5.3

## Instalação
1. Instale Node.js LTS.
2. Abra o terminal nesta pasta.
3. Execute `npm install`.
4. Execute `npm start`.
5. Jogo: http://localhost:3000
6. Editor: http://localhost:3000/editor.html

## Personagem
Nesta versão permanece somente o personagem masculino original. A implementação e os sprites femininos foram removidos; uma nova versão feminina será integrada quando forem fornecidos sprites adequados.

## Colisões de plataformas
- Plataformas sólidas têm colisão superior, lateral e inferior.
- O jogador pode pousar sobre elas, bater a cabeça na parte inferior e ser bloqueado pelas laterais.
- Somente os pisos Normal e Grudento (piso de maior fricção) permitem escalar as laterais, pressionando na direção da parede.
- Ao pressionar pulo durante o contato escalável, o personagem dá um impulso para subir.
- Piso Fantasma e Água mantêm seus comportamentos especiais sem colisão sólida completa.
- A altura configurada no editor (`h`) é usada tanto na renderização quanto na colisão.

## Editor
Ferramentas para criar pisos, objetos, configurar dimensões e testar mapas. A serra móvel é exibida com a imagem estática no editor e usa a animação giratória no jogo. O supertrampolim é um objeto independente e impulsiona o jogador mais alto.

## Recursos removidos
Não estão incluídas as pastas `public/assets/tilesets`, `public/assets/source_packs` e `public/assets/particles`.

## GitHub Pages — versão estática

A pasta `docs/` contém uma versão individual do jogo, com Phaser incluído e a simulação original adaptada para execução no navegador. Não precisa de npm, servidor local ou CDN. A versão original multiplayer permanece em `public/` e `server.js`.

### Publicar
1. Crie um repositório público no GitHub, por exemplo `Chained2D`.
2. Extraia o ZIP e envie o conteúdo da pasta do projeto (incluindo `docs/`) para a branch `main`.
3. Abra Settings > Pages. Em Build and deployment, selecione Deploy from a branch, `main` e `/docs`. Clique Save.
4. Aguarde a publicação e abra o endereço informado pelo GitHub, por exemplo `https://SEU-USUARIO.github.io/Chained2D/`.
5. O editor estará em `editor.html` nesse mesmo endereço.

### Jogar e editar
- Selecione Treinamento ou uma das fases incluídas e clique Jogar.
- A/D ou setas: movimento; W, espaço ou seta para cima: pulo; S ou seta para baixo: agachar.
- O editor permite salvar mapas no armazenamento local do navegador, importar/exportar JSON e testar fases. Os mapas locais não são compartilhados entre dispositivos; exporte backups.
- Para publicar fases para todos, adicione seus objetos JSON ao array em `docs/maps.json`. Para novos fundos, adicione o arquivo em `docs/fundos/` e uma entrada com `name` e `type` em `docs/backgrounds.json`.
- O modo cooperativo com corrente entre dois jogadores não está disponível no Pages: exige o servidor original Node.js hospedado separadamente. A versão estática é individual.
- Não abra o HTML diretamente por file://; a leitura dos JSON exige hospedagem HTTP/HTTPS.

### Validação
Scripts verificados com `node --check`. A publicação real no GitHub e o teste visual em navegador não foram realizados.
