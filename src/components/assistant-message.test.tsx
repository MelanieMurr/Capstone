import {describe,it,expect} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import AssistantMessage from "./assistant-message";
describe("assistant response rendering",()=>{
 it("renders readable Markdown without interpreting model-supplied HTML",()=>{
  const html=renderToStaticMarkup(<AssistantMessage text={'## Plan\n\nUse **small steps** and `tests`.\n\n- First\n- Second\n\n```js\nconsole.log("safe");\n```\n\n<img src=x onerror=alert(1)>'}/>);
  expect(html).toContain('<h4>Plan</h4>');expect(html).toContain('<strong>small steps</strong>');expect(html).toContain('<code>tests</code>');expect(html).toContain('<li>First</li>');expect(html).toContain('&lt;img');expect(html).not.toContain('<img');expect(html).toContain('<pre><code>');
 });
});
