FROM node:22-slim

RUN npm install -g claude-max-api-proxy @anthropic-ai/claude-code

# Claude CLI refuses --print as root; create a non-root user
RUN groupadd -r claude && useradd -r -g claude -m -d /home/claude claude

COPY entrypoint.mjs /app/entrypoint.mjs

EXPOSE 3456

USER claude

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "process.exit(0)" || exit 1

CMD ["node", "/app/entrypoint.mjs"]
