# Build the API. Frontend is a static Vite app; deploy it separately.
FROM node:20-alpine AS build
WORKDIR /app
COPY apps/api/package*.json ./apps/api/
RUN npm --prefix apps/api ci
COPY apps/api ./apps/api
COPY database ./database
RUN npm --prefix apps/api run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/apps/api/dist ./dist
COPY --from=build /app/apps/api/node_modules ./node_modules
COPY --from=build /app/apps/api/package.json ./package.json
EXPOSE 4000
CMD ["node", "dist/index.js"]
