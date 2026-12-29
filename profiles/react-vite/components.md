# Components

- **Write a new component like its neighbors:** function or class, type of export, place of the props. React still
  supports classes, and only a class can be an error boundary, but it advises against them in new code. Which one new parts use is
  a decision of the team, and rewriting one is a task of its own
  ([React](https://react.dev/reference/react/Component), 2026-12-29)
- **React 19: take `ref` as a prop.** `forwardRef` is not needed any more, but it still works: leave it where it is. Before 19, `ref` does not
  arrive without it ([React](https://react.dev/reference/react/forwardRef), 2026-12-29)
- **React 19: `propTypes` check nothing** and say nothing, and `defaultProps` of functions are gone. Use types and default values. In a project
  before 19, `prop-types` still work: keep to them if the project uses them
  ([React](https://react.dev/blog/2024/04/25/react-19-upgrade-guide#removed-proptypes-and-defaultprops), 2026-12-29)
- **Types of React 19:** `useRef` needs an argument, and a ref callback may return only a cleanup function. Write
  `ref={(node) => { box = node; }}` ([React](https://react.dev/blog/2024/04/25/react-19-upgrade-guide#typescript-changes), 2026-12-29)
- **Never define a component inside another one.** It is a new component at each render, and the state below it is lost
  ([React](https://react.dev/learn/preserving-and-resetting-state), 2026-12-29)
- **To start again with fresh state, change the `key`.** Do not clear fields in an Effect
  ([React](https://react.dev/learn/you-might-not-need-an-effect#resetting-all-state-when-a-prop-changes), 2026-12-29)
- **Variants have names.** One prop `variant="danger"` instead of several switches that exclude each other. (our rule)
- **An error boundary around each page** keeps one broken part from emptying the whole window. It does not catch errors in event handlers
  and requests: these need a state of their own ([React](https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary), 2026-12-29)
- **Strict Mode runs renders twice in development,** from React 18 on also Effects, from 19 on also ref callbacks. If something breaks there, a cleanup is missing. Do not
  remove Strict Mode ([React](https://react.dev/reference/react/StrictMode), 2026-12-29)
- **Look for `babel-plugin-react-compiler`.** With the compiler, new code needs no `useMemo`, `useCallback` or `memo`. Leave those that are
  there. Without it, measure first
  ([React](https://react.dev/learn/react-compiler/introduction#what-should-i-do-about-usememo-usecallback-and-reactmemo), 2026-12-29)
