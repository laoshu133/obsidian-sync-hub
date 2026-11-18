import { useStore } from "./store";

export const filesApi = {
  getTree: async () => useStore.getState().tree,
};
