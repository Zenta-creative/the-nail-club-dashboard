import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  base: "./",
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, ".") } },
  build: {
    rolldownOptions: {
      output: {
        // Bibliotheken apart van de eigen code, zodat de bundels overzichtelijk blijven.
        advancedChunks: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: "react-aria", test: /node_modules[\\/](react-aria|react-aria-components|react-stately|@react-aria|@react-stately|@internationalized)/ },
            { name: "charts", test: /node_modules[\\/](recharts|d3-|victory|decimal\.js)/ },
            { name: "vendor", test: /node_modules/ },
          ],
        },
      },
    },
  },
});
