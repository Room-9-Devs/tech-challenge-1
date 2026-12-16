FROM node:24-alpine AS base

# Aplica correções de segurança do Alpine (ex.: OpenSSL) ainda não publicadas na imagem base
RUN apk upgrade --no-cache

WORKDIR /app
RUN chown node:node /app

# ---------- Desenvolvimento: usado pelo docker-compose.yml, com hot reload ----------
FROM base AS development

# O npm empacotado no node:24-alpine traz brace-expansion/undici vulneráveis
RUN npm install -g npm@11.21.1 && npm cache clean --force

# CVE-2026-109869 (undici 6.29.0, embutido no npm): nenhum npm publicado traz a correção
# (6.29.1) e o undici não é dependência do projeto, então o lock não resolve. Corrigido
# aqui para manter o Node 24 LTS; remover quando o npm embutir o undici >= 6.29.1
RUN cd /tmp \
 && npm pack undici@6.29.1 --silent \
 && tar -xzf undici-6.29.1.tgz \
 && rm -rf "$(npm root -g)/npm/node_modules/undici" \
 && mv package "$(npm root -g)/npm/node_modules/undici" \
 && rm -rf /tmp/undici-6.29.1.tgz /root/.npm

# Não roda como root (Trivy DS-0002)
USER node

COPY --chown=node:node package*.json ./
RUN npm install

COPY --chown=node:node . .

EXPOSE 3000

CMD ["npm", "run", "start:dev"]

# ---------- Build: compila e descarta as dependências de desenvolvimento ----------
FROM base AS build

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build && npm prune --omit=dev

# ---------- Produção: imagem publicada pelo CI ----------
FROM base AS production

ENV NODE_ENV=production

# O npm não é usado em produção; removê-lo elimina as vulnerabilidades que ele embute
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

# Não roda como root (Trivy DS-0002)
USER node

EXPOSE 3000

CMD ["node", "dist/main"]
