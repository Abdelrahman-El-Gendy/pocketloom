import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/lora/400.css";
import "@fontsource/lora/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@pocketloom/tokens/tokens.css";
import "@pocketloom/ui/ui.css";
import "./app.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Login, Verify } from "./Auth";
import { Dashboard } from "./Dashboard";
import { Editor } from "./Editor";
import { NewProject } from "./NewProject";

const router = createBrowserRouter([
  { path: "/", element: <Editor /> },
  { path: "/p/:projectId", element: <Editor /> },
  { path: "/projects", element: <Dashboard /> },
  { path: "/new", element: <NewProject /> },
  { path: "/login", element: <Login /> },
  { path: "/auth/verify", element: <Verify /> },
]);
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
