FROM scratch
WORKDIR /app/backend

COPY docker/runtime-rootfs/ /
COPY docker/tmp/ /tmp/
ENV NODE_ENV=production

COPY backend/package*.json ./
COPY backend/node_modules ./node_modules
COPY backend/prisma ./prisma
COPY backend/dist ./dist

EXPOSE 7241
CMD ["/usr/bin/node", "/app/backend/dist/main.js"]
