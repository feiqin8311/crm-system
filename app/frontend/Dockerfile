FROM scratch
WORKDIR /app/frontend

COPY docker/runtime-rootfs/ /
COPY frontend/dist ./dist
COPY frontend/share-auth.mjs ./share-auth.mjs
COPY frontend/share-server.mjs ./share-server.mjs

ENV SHARE_HOST=0.0.0.0
ENV SHARE_PORT=80
ENV BACKEND_ORIGIN=http://backend:7241

EXPOSE 80
CMD ["/usr/bin/node", "/app/frontend/share-server.mjs"]
