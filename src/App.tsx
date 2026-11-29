import React from "react";
import TreeVisualizer from "./TreeVisualizer";

const MyChildComponent = ({ text }: { text: string }) => {
  return (
    <div>
      <h1>My Child Component</h1>
      <p>{text}</p>
    </div>
  );
};
MyChildComponent.displayName = "MyChildComponent";

const MyComponent = ({ children }: React.PropsWithChildren) => <div>{children}</div>;
MyComponent.displayName = "MyComponent";

export default function App() {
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
