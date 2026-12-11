import "@pocketloom/tokens/tokens.css";
import "@pocketloom/ui/ui.css";
import "./app.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Login, Verify } from "./Auth";
import { Editor } from "./Editor";

const router = createBrowserRouter([
  { path: "/", element: <Editor /> },
  { path: "/p/:projectId", element: <Editor /> },
  { path: "/login", element: <Login /> },
  { path: "/auth/verify", element: <Verify /> },
]);
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
