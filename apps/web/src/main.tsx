import "@pocketloom/tokens/tokens.css";
import "@pocketloom/ui/ui.css";
import "./app.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Editor } from "./Editor";

const router = createBrowserRouter([{ path: "/", element: <Editor /> }, { path: "/p/:projectId", element: <Editor /> }]);
createRoot(document.getElementById("root")!).render(<StrictMode><RouterProvider router={router} /></StrictMode>);
