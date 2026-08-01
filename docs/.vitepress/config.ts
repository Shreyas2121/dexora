import { defineConfig } from "vitepress";

export default defineConfig({
  title: "Dexora",
  description: "A typed, provider-neutral runtime for observable and safety-bounded AI agents.",
  cleanUrls: true,
  lastUpdated: true,
  themeConfig: {
    nav: [
      { text: "Product", link: "/PRODUCT_SPEC" },
      { text: "Architecture", link: "/ARCHITECTURE" },
      { text: "Roadmap", link: "/IMPLEMENTATION_PLAN" },
    ],
    sidebar: [
      {
        text: "Project",
        items: [
          { text: "Introduction", link: "/" },
          { text: "Product specification", link: "/PRODUCT_SPEC" },
          { text: "Architecture", link: "/ARCHITECTURE" },
          { text: "Core contracts", link: "/CORE_CONTRACTS" },
          { text: "Typed tools", link: "/TOOLS" },
          { text: "Agents and handoffs", link: "/AGENTS_AND_HANDOFFS" },
          { text: "Providers and testing", link: "/PROVIDERS_AND_TESTING" },
          { text: "Runtime events", link: "/EVENTS" },
          { text: "Implementation plan", link: "/IMPLEMENTATION_PLAN" },
          { text: "Decision log", link: "/DECISIONS" },
        ],
      },
    ],
    outline: [2, 3],
    search: {
      provider: "local",
    },
  },
});
