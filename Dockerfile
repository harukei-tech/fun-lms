# 開発用コンテナ。ソースは compose.yml でマウントし、node_modules は名前付きボリュームに置く（ホストを汚さない）
FROM node:22-bookworm-slim

# 名前付きボリュームは、初回のマウント時にイメージ側の所有者を引き継ぐ。node ユーザーで書けるよう先に作っておく
# /data は進捗DB（SQLite）の置き場
RUN mkdir -p /app/node_modules /home/node/.npm /data \
 && chown -R node:node /app /home/node/.npm /data

USER node
WORKDIR /app
EXPOSE 5173
