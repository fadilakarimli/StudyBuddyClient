import { configureStore } from "@reduxjs/toolkit";
import { aiApi } from "../features/ai/aiApi";

export const store = configureStore({
  reducer: {
    [aiApi.reducerPath]: aiApi.reducer,
  },
  middleware: (gDM) => gDM().concat(aiApi.middleware),
});