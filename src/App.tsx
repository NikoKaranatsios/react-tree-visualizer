import React from "react";
import ReactDOM from "react-dom/client";
import TreeVisualizer from "./TreeVisualizer";

const MyChildComponent = ({ text }: { text: string }) => {
  return (
    <div>
      <h1>My Child Component</h1>
      <p>{text}</p>
    </div>
  );
};

const MyComponent = ({ children }: React.PropsWithChildren) => <div>{children}</div>;

function App() {
  return (
    <React.StrictMode>
      <div className="App">
        <TreeVisualizer
          component={(
            <MyComponent>
              <section>
                <MyChildComponent text="Example child" />
              </section>
            </MyComponent>
          )}
          maxDepth={2}
          showProps={true}
          highlightColor={"#FF5722"}
        />
      </div>
    </React.StrictMode>
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <App />
);
