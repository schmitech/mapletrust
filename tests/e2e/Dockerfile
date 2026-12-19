FROM mcr.microsoft.com/playwright:v1.66.1-noble
WORKDIR /e2e
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY playwright.config.ts ./
COPY specs ./specs
USER pwuser
ENV CI=1
CMD ["npx", "playwright", "test"]
