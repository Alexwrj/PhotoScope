# CardScope — Engineering Guidelines

## Project Overview

CardScope is a frontend application for loading, exploring and searching large trading card collections.

The project demonstrates maintainable frontend architecture, explicit dependency management, reactive state, cancellable data loading and virtualized rendering.

Architectural decisions must prioritize clarity, correctness, maintainability and testability over demonstrating unnecessary complexity.

## Development Workflow

- Implement only the currently assigned iteration.
- Do not implement functionality planned for subsequent iterations.
- Inspect existing code and configuration before making changes.
- Preserve existing architectural decisions and established conventions.
- Do not introduce new dependencies without explicit approval.
- Do not perform unrelated refactoring.
- Report architectural concerns instead of silently changing the agreed architecture.
- Do not bypass dependency compatibility checks using `--force` or `--legacy-peer-deps`.
- Do not create commits or push changes unless explicitly requested.
- Keep changes small, focused and independently reviewable.
- Every implementation must be understandable and defensible during code review.

## Technology Stack

The planned technology stack includes:

- React and TypeScript.
- Vite.
- MobX and mobx-react-lite.
- TanStack Query.
- Axios.
- Zod.
- TanStack Table and TanStack Virtual.
- Material UI.
- CSS Modules.
- Vitest and React Testing Library.
- ESLint and Prettier.
- npm.
- Docker Compose.

Dependencies must be introduced only when required by the current iteration.

The presence of a technology in this document does not authorize its immediate installation.

## Architectural Principles

The application follows a modular MVVM architecture extended with entity-oriented controllers and explicit dependency injection.

The architecture is project-specific and does not claim strict compliance with Feature-Sliced Design or Clean Architecture.

Apply:

- Separation of concerns.
- Single responsibility.
- Explicit ownership of state and resources.
- Dependency inversion where it provides practical value.
- Composition over inheritance.
- KISS and YAGNI.

Do not introduce abstractions solely to demonstrate knowledge of architectural patterns.

## Module Organization

The planned top-level module structure is:

- `app`: application composition, initialization and configuration.
- `pages`: page-level composition and functional models.
- `widgets`: composed presentation blocks.
- `features`: user-facing capabilities.
- `entities`: domain entities, collections and related operations.
- `core`: reusable technical infrastructure.

Create directories only when they contain actual functionality.

Do not create empty architectural layers or placeholder modules.

Modules must have explicit responsibilities and clear public boundaries.

### Dependency Direction

Dependencies flow from higher-level modules toward lower-level modules:

`app → pages → widgets → features → entities → core`

Layers may be skipped when appropriate.

Lower-level modules must not depend on higher-level modules.

Avoid circular dependencies and implicit coupling between sibling modules.

Cross-module imports must use the module's public API when a public boundary exists.

Internal module files may use direct relative imports.

Do not introduce barrel files for every directory.

## MVVM Responsibilities

### Model

A Model owns and orchestrates a functional object graph.

Its responsibilities include:

- Composing controllers and ViewModels.
- Establishing relationships between module dependencies.
- Coordinating activation and deactivation.
- Managing the lifecycle of owned objects and resources.

Models must not accumulate unrelated business logic or become general-purpose state containers.

Models do not need to be observable unless they own reactive state.

### Controller

A Controller owns operations and invariants associated with a domain entity or collection.

Controllers:

- Expose domain-oriented operations.
- Provide reactive access to relevant state.
- Coordinate domain operations with repositories and infrastructure.
- Delegate specialized algorithms to pure functions where appropriate.
- Remain independent of React and presentation details.

Controllers must not know about:

- UI components.
- DOM elements.
- CSS.
- Visual highlighting.
- Table virtualization.
- Input-specific interaction details.

Controllers must support scoped instantiation rather than relying on global singleton instances.

Multiple controller instances may share the same server-state cache while maintaining independent client-side state.

Shared query keys imply shared server-state identity and potentially shared request cancellation.

### ViewModel

A ViewModel exposes presentation-oriented state and commands to a View.

ViewModels:

- Delegate domain operations to controllers.
- Own presentation-specific state and interaction behavior.
- Expose computed presentation properties where appropriate.
- Remain independent of React components and the DOM.

ViewModels must not perform HTTP requests directly.

ViewModels must not directly invoke methods of other ViewModels to synchronize state.

Prefer reactive dependencies over imperative synchronization.

Do not introduce a ViewModel that only forwards properties without providing a meaningful presentation responsibility.

### View

React components represent the View layer.

Views:

- Render reactive state.
- Delegate user actions to ViewModels.
- Own DOM-specific and rendering-specific behavior.
- Handle accessibility and visual presentation.
- Integrate rendering libraries such as TanStack Virtual.

Views must not contain domain orchestration, HTTP transport logic or independent copies of domain state.

React-local state is allowed for genuinely local presentation concerns.

### Repository

Repositories encapsulate external data access.

Repositories:

- Execute requests through the configured HTTP client.
- Validate external responses.
- Return typed domain data.
- Accept cancellation signals where required.
- Expose transport progress through explicit callbacks when required.

Repositories must not depend on Views, ViewModels or controllers.

Do not introduce DTOs, mappers or repository interfaces without a concrete reason.

## Dependency Injection and Composition

Use explicit constructor-based dependency injection for stateful application objects.

Application-level infrastructure is composed through `createApp()`.

Functional Models may compose and own their internal object graphs.

Do not use:

- Dependency injection containers.
- Service locators.
- Hidden global mutable state.
- Global singleton controllers or ViewModels.
- Implicit dependency creation inside domain operations.

Shared infrastructure instances, such as QueryClient and a configured Axios instance, must have explicit ownership and be passed to their consumers.

Do not introduce interfaces solely to satisfy an architectural pattern.

Introduce contracts when they establish meaningful boundaries, enable substitution or improve testability.

## Lifecycle and Resource Management

Constructors should initialize objects and dependencies without starting external side effects.

Do not start network requests, timers or active subscriptions directly inside constructors.

Resource ownership must be explicit.

Subscriptions, timers and other disposable resources must be released when their owner is deactivated or destroyed.

Lifecycle behavior must remain correct under React StrictMode, including repeated activation and cleanup.

Do not disable StrictMode or introduce flags solely to suppress its development behavior.

Do not introduce a generic lifecycle framework unless justified by actual repeated requirements.

Concrete lifecycle contracts must be established during the relevant implementation iteration.

## State Management

### Server State

TanStack Query is the single source of truth for server state.

Use TanStack Query for:

- Server data caching.
- Query identity.
- Request lifecycle.
- Request deduplication.
- Cancellation.
- Refetching.
- Error state.

Do not duplicate server data in independently mutable MobX stores.

Query keys must describe the identity of the server resource.

Do not include local presentation state in query keys unless it changes the requested server resource.

### Client State

Use MobX for:

- Client-side domain state.
- Presentation-oriented state.
- Reactive derived values.
- Local search criteria.
- Download progress not represented by TanStack Query.

Prefer explicit `makeObservable` annotations.

Use `observable.ref` for immutable external data references where deep observability is unnecessary.

Use computed properties for derived state.

Do not maintain independently mutable copies of computed values.

Do not introduce MobX into objects that do not require reactivity.

### TanStack Query Integration

Stateful controllers should integrate TanStack Query through QueryObserver when query ownership belongs to the functional object graph.

QueryObserver subscriptions must have explicit lifecycle management.

Reactive references to observer results are allowed.

Independent copies of server data are not allowed.

Do not create a generic MobX–TanStack Query integration framework before implementing and evaluating concrete use cases.

## HTTP and Cancellation

Use Axios as the HTTP transport.

Do not implement custom HTTP clients or streaming infrastructure when existing library capabilities satisfy the requirements.

Use the AbortSignal provided by TanStack Query for query cancellation.

Pass cancellation signals through repositories to the HTTP transport.

Do not create redundant AbortController instances for requests already managed by TanStack Query.

Cancellation must not be presented as an ordinary network failure.

External callbacks, including download progress callbacks, must not update state belonging to a newer or cancelled operation.

Query keys alone must not be assumed to protect side effects outside TanStack Query.

## Download Progress

Download progress must reflect actual transport information.

Do not simulate progress or invent percentages.

When the total response size is available, calculate progress from received and total bytes.

When the total response size is unavailable, represent progress as indeterminate.

The selected data source must be verified against the explicit percentage-progress requirement before the download feature is accepted.

Distinguish network transfer completion from successful data validation and query completion.

Do not report a successful download before the data is available for consumption.

## Data Validation

Treat external data as untrusted.

Validate API responses at the repository boundary using Zod.

Prefer inferred TypeScript types from validation schemas when appropriate.

Do not maintain redundant schema and type definitions without justification.

Do not use type assertions as a substitute for runtime validation.

Validation failures must be handled explicitly.

## TypeScript

Maintain strict TypeScript configuration.

- Do not use `any`.
- Use `unknown` at untrusted boundaries.
- Narrow types explicitly.
- Avoid unjustified type assertions.
- Avoid non-null assertions unless an invariant is clearly established.
- Do not use `@ts-ignore` or `@ts-nocheck`.
- Do not disable compiler checks to make code compile.
- Prefer discriminated unions for mutually exclusive application states.
- Prefer readonly collections when consumers must not mutate them.
- Use explicit types at meaningful public boundaries.
- Allow inference for straightforward local implementation details.

Do not introduce unnecessary generic parameters or complex type-level abstractions.

## React

Use functional components.

Use `observer` for components consuming MobX reactive state.

Do not wrap every component in `observer` without a reason.

Do not use `useEffect` to synchronize state that can be derived directly.

Use effects for actual external synchronization and resource lifecycle management.

Do not introduce `useMemo`, `useCallback` or `React.memo` mechanically.

Memoization must address a concrete rendering, identity or performance requirement.

Keep rendering logic declarative.

Do not perform side effects during rendering.

Do not create resource-owning application objects on every render.

Use stable entity identifiers as React keys.

Do not use array indexes as keys for dynamic collections.

## Search and Derived Collections

Search operates locally on the loaded card collection.

Distinguish between:

- Current input value.
- Applied search criteria.
- Derived search results.

Debounce belongs to the presentation interaction layer.

Domain filtering must not depend on input components or debounce timing.

Search results must be derived from the current collection and applied search criteria.

Do not maintain a separately mutable filtered collection.

Search highlighting must use the same applied criteria as filtering.

Treat search input as literal user-provided text.

Do not interpret arbitrary user input as executable regular expressions or HTML.

## Rendering and Virtualization

Use TanStack Virtual for large collection rendering.

Use TanStack Table where its capabilities provide concrete value.

Do not render the complete collection into the DOM.

Use stable row identifiers.

Avoid unnecessary transformations of the entire dataset during rendering.

Image previews must have explicit dimensions to prevent layout shifts.

Handle image loading failures gracefully.

Virtualization and scroll management belong to the presentation layer.

Performance optimizations must be justified by observable behavior or clear algorithmic requirements.

## UI and Design System

Use Material UI with a centralized application theme.

The visual direction is a modern, light enterprise interface using a Slate and Indigo palette.

Use CSS Modules for custom component styling.

Centralize reusable design tokens, including:

- Colors.
- Typography.
- Spacing.
- Border radii.
- Relevant component dimensions.

Do not scatter repeated design values across components.

Do not introduce additional styling frameworks.

Use Material UI components directly unless a wrapper provides meaningful reusable behavior.

The search input must use a native HTML input element, as required by the assignment.

Maintain semantic HTML, keyboard accessibility, visible focus states and accessible labels.

Provide meaningful loading, cancellation, error and empty states.

Do not use `dangerouslySetInnerHTML` for search highlighting.

The application interface is written in English.

## Naming Conventions

Names must communicate domain meaning and responsibility.

Use:

- PascalCase for classes, React components and types.
- camelCase for functions, methods and variables.
- Descriptive boolean names such as `isDownloading` or `hasResults`.
- Action-oriented method names such as `applyQuery`, `cancelDownload` and `clearSearch`.

Use PascalCase filenames for primary classes and React components.

Use camelCase filenames for standalone functions.

Use kebab-case for multiword module directories.

Avoid:

- Unexplained abbreviations.
- Generic names such as `Manager`, `Helper`, `Utils` or `Data` without domain context.
- Names that describe implementation details instead of responsibility.
- Inconsistent naming for equivalent concepts.

Prefer consistent terminology throughout the application.

## Testing Strategy

Use Vitest and React Testing Library.

Tests must verify meaningful behavior and architectural invariants rather than implementation details.

Colocate tests with the modules they verify.

### Unit Tests

Cover pure functions and stateful application objects independently of React where appropriate.

Relevant scenarios include:

- Search normalization and filtering.
- Literal text matching and highlighting.
- Debounce behavior.
- Controller operations.
- Download progress calculation.
- Cancellation.
- Stale callback protection.
- Resource cleanup.

### Integration Tests

Verify meaningful interactions between application layers.

Relevant scenarios include:

- Repository response validation.
- QueryObserver and MobX integration.
- Successful data loading.
- Cancellation and retry.
- Failed requests.
- Search behavior after data loading.
- Lifecycle cleanup and repeated activation.

### Component Tests

Test user-observable behavior.

Prefer accessible queries and realistic user interactions.

Do not test private component implementation details.

Verify virtualization through appropriate browser-level checks when DOM emulation cannot represent real layout behavior.

### Test Isolation

Automated tests must not depend on the availability of the public TCGdex API.

Use explicit dependency injection, deterministic test doubles and controlled asynchronous operations.

Use MSW only if introduced and approved during the relevant testing iteration.

Use fake timers for deterministic debounce tests and restore real timers during cleanup.

Use controllable promises for asynchronous race-condition scenarios.

Create isolated stateful dependencies and QueryClient instances for independent tests where necessary.

Release subscriptions, timers and query resources after tests.

### Testing Anti-patterns

Do not:

- Mock React or MobX internals.
- Mock entire architectural layers indiscriminately.
- Spy on private implementation details.
- Introduce dynamic imports solely to manipulate mock initialization order.
- Use module resets without a demonstrated requirement.
- Use arbitrary real-time sleeps.
- Modify production architecture solely to accommodate fragile tests.
- Disable StrictMode to make tests pass.
- Test trivial getters without meaningful behavior.
- Introduce large snapshots as a substitute for behavioral assertions.
- Pursue coverage percentages at the expense of meaningful verification.

## Code Quality

Prefer small, cohesive modules with explicit responsibilities.

Extract functionality when it has an independent responsibility, meaningful reuse or independently testable behavior.

Do not split code mechanically according to file length.

Avoid unnecessary indirection.

Avoid duplicated business rules.

Do not introduce generic utilities before a concrete need exists.

Do not add comments that merely repeat the code.

Document non-obvious invariants, architectural constraints and intentional trade-offs.

Do not leave dead code, unused imports or obsolete configuration.

Do not use dynamic imports as a workaround for architectural coupling.

Dynamic imports for legitimate code splitting are allowed when justified.

## Error Handling

Distinguish between:

- Network failures.
- Response validation failures.
- User cancellation.
- Unexpected application errors.

Do not silently swallow exceptions.

Do not expose raw technical exceptions directly to users.

Preserve useful diagnostic information without leaking sensitive data.

Handle expected operational failures at the appropriate architectural boundary.

Do not introduce a global error-handling framework prematurely.

## Definition of Done

An implementation is complete when:

- The assigned scope is implemented.
- Architectural conventions are preserved.
- Relevant behavior is covered by meaningful tests.
- Existing functionality remains operational.
- No unauthorized dependencies are introduced.
- No unnecessary abstractions or unrelated changes are introduced.
- Type checking passes.
- Linting passes.
- Relevant tests pass when test infrastructure is available.
- Production build succeeds.
- Resource ownership and cleanup are correct.
- Known limitations and deviations are documented.

Execute applicable checks rather than assuming their success.

If a check cannot be executed, report the reason explicitly.

## Implementation Reports

After completing an iteration, report:

1. Implemented changes.
2. Added or modified files.
3. Architectural decisions and their rationale.
4. Dependencies added or changed.
5. Tests added or updated.
6. Actual verification results.
7. Known limitations and risks.
8. Deviations from the assigned scope.

Stop after completing the assigned iteration and wait for review.
