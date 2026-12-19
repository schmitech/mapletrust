# MapleTrust Financial — Cybersecurity Demonstration Sandbox

## 1. Objective

Build a fully functional, self-contained web application representing
a fictional Canadian financial institution called MapleTrust Financial.

The application will serve as a demonstration environment during a live
webinar about AI-assisted cybersecurity assessments using ARTEX.

The application must behave like an independent business application.

All assessment findings must originate from actual external assessment
activity. The application must never fabricate, simulate, anticipate
or generate assessment findings.

The application must be visually convincing, functionally complete,
reproducible and easy to reset.

All financial information and customer identities must be synthetic.

## 2. Core principles

- Real application functionality.
- Real HTTP requests and responses.
- Real database persistence.
- Real authentication and authorization.
- Real business logic.
- Real application logging.
- Real security telemetry.
- No simulated vulnerabilities.
- No predefined assessment findings.
- No fabricated security evidence.
- No predetermined assessment outcomes.
- No hardcoded ARTEX integration.
- No deliberately introduced exploitable weaknesses.

ARTEX must operate independently from the application.

## 3. Technology stack

### Frontend

- React
- TypeScript
- Vite
- Tailwind CSS
- Lucide icons
- Recharts
- React Router

### Backend

- Python
- FastAPI
- SQLAlchemy
- Alembic
- Pydantic
- PostgreSQL
- Structured JSON logging

### Infrastructure

- Docker
- Docker Compose
- Nginx
- Makefile

### Testing

- pytest
- Playwright

Use current stable, mutually compatible dependencies.

## 4. Project structure

mapletrust/
├── frontend/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   ├── models/
│   │   ├── schemas/
│   │   ├── services/
│   │   ├── middleware/
│   │   ├── security/
│   │   └── core/
│   ├── migrations/
│   └── tests/
├── database/
│   └── seed/
├── infrastructure/
│   └── nginx/
├── observability/
├── scripts/
├── docs/
├── tests/
├── docker-compose.yml
├── Makefile
├── .env.example
├── .gitignore
└── README.md

## 5. Application design

Create a polished, professional Canadian digital banking experience.

### Brand

- Name: MapleTrust Financial
- Tagline: Banking with confidence.
- Primary colour: Deep navy blue
- Secondary colour: Emerald green
- Background: White and light grey
- Typography: Clean, contemporary sans-serif
- Logo: Original minimalist maple leaf

### User experience

- Responsive dashboard.
- Collapsible navigation sidebar.
- Professional account cards.
- Transaction tables.
- Interactive financial charts.
- Clear form validation.
- Confirmation dialogs.
- Loading indicators.
- Empty states.
- Error handling.
- Accessible navigation.
- Canadian English spelling.
- Canadian currency formatting.

Include a discreet but visible "Demo Environment" indicator.

Avoid excessive gradients, oversized typography, decorative clutter
and generic landing-page designs.

The application should resemble an established financial institution.

## 6. Functional requirements

### 6.1 Public website

Implement:

- Homepage.
- Personal banking information.
- Financial products.
- Mortgage calculator.
- Branch directory using fictional locations.
- Contact form with local persistence.
- Customer login.
- Frequently asked questions.

### 6.2 Authentication

Implement:

- Customer login.
- Administrator login.
- Logout.
- Session management.
- Password changes.
- Session expiration.
- Authentication event logging.
- Role-based access control.

Use established authentication libraries and secure defaults.

### 6.3 Customer dashboard

Display:

- Customer greeting.
- Total available balance.
- Chequing account.
- Savings account.
- Credit card balance.
- Recent transactions.
- Monthly spending chart.
- Scheduled payments.
- Notifications.
- Quick actions.

All values must originate from the database.

### 6.4 Account management

Implement:

- Account listings.
- Account details.
- Account balances.
- Transaction history.
- Transaction details.
- Date-range filtering.
- Transaction search.
- Transaction categories.
- Pagination.
- CSV export.

### 6.5 Fund transfers

Implement functional transfers between accounts belonging
to the authenticated customer.

Include:

- Source account.
- Destination account.
- Transfer amount.
- Description.
- Transfer confirmation.
- Transaction receipt.
- Balance updates.
- Transaction history.
- Audit records.

Use database transactions to preserve financial consistency.

No real payment processing or external banking integrations.

### 6.6 Bill payments

Implement:

- Fictional payees.
- Payee management.
- One-time payments.
- Scheduled payments.
- Payment history.
- Payment cancellation.

All payments must remain internal to the sandbox.

### 6.7 Document management

Implement:

- Monthly account statements.
- PDF generation using synthetic account data.
- Document listings.
- Statement filtering.
- Document previews.
- Document downloads.
- Document ownership verification.

### 6.8 Customer profile

Implement:

- Personal information.
- Mailing address.
- Telephone number.
- Email address.
- Communication preferences.
- Password management.
- Security preferences.

### 6.9 Customer support

Implement:

- Support ticket creation.
- Ticket categories.
- Ticket descriptions.
- Ticket history.
- Customer replies.
- Staff replies.
- Ticket status management.

### 6.10 Administration

Implement an administrator dashboard containing:

- Customer management.
- Account management.
- Customer status.
- Transaction monitoring.
- Support ticket management.
- Application activity.
- Authentication history.
- Audit logs.

Enforce appropriate authorization for all administrative operations.

## 7. REST API

Implement a consistent REST API under /api/v1.

Organize the API into the following business domains:

- Authentication
- Customers
- Accounts
- Transactions
- Transfers
- Payments
- Payees
- Documents
- Profiles
- Notifications
- Support
- Administration

Requirements:

- Consistent JSON responses.
- Appropriate HTTP status codes.
- Request validation.
- Response schemas.
- Pagination.
- Error handling.
- Authentication and authorization.
- OpenAPI documentation.
- Request correlation identifiers.

All frontend functionality must use the actual backend API.

Do not use mocked API responses.

## 8. Database and synthetic data

Use PostgreSQL with version-controlled migrations.

Generate deterministic synthetic data containing approximately:

- 50 customers.
- 120 bank accounts.
- 2,000 historical transactions.
- 100 financial statements.
- 30 support tickets.
- 25 fictional payees.
- 50 scheduled payments.
- 100 notifications.
- 2 administrators.

Generate realistic financial activity covering the previous
12 months.

Use fictional names, reserved email domains, fictional addresses
and synthetic account identifiers.

Ensure that:

- Transaction histories reconcile with account balances.
- Statements match transaction records.
- Customer relationships are consistent.
- Historical activity is distributed realistically.
- The same seed produces the same dataset.

Provide demonstration accounts with locally generated credentials.

Never use real customer information.

## 9. Security baseline

Implement conventional application security controls using
established framework capabilities.

Include:

- Secure password hashing.
- Authentication.
- Server-side authorization.
- Input validation.
- Parameterized database operations.
- Resource ownership verification.
- Secure session handling.
- Appropriate HTTP security headers.
- Restricted CORS configuration.
- Rate limiting.
- Safe error handling.
- Audit logging.
- Environment-based secret management.

Do not implement custom cryptographic algorithms.

Keep security controls independent of ARTEX.

Do not detect ARTEX specifically or alter application behaviour
based on the identity of an assessment tool.

## 10. Live observability dashboard

This is an important component of the webinar presentation.

Create a separate, presenter-only observability dashboard that
displays actual application activity in real time.

The dashboard must be visually suitable for screen sharing.

### 10.1 Live metrics

Display:

- Total HTTP requests.
- Requests per second.
- Successful requests.
- Client errors.
- Server errors.
- Average response time.
- P95 response time.
- Active authenticated sessions.
- Authentication successes.
- Authentication failures.
- Authorization denials.
- Rate-limit events.

### 10.2 Live request activity

Display a continuously updating table containing:

- Timestamp.
- HTTP method.
- Sanitized request path.
- HTTP status code.
- Response duration.
- Request correlation ID.
- Authenticated role, when applicable.

Use colour coding for different HTTP status categories.

Support:

- Pause and resume.
- Filtering.
- Search.
- Automatic scrolling.
- Clearing the current dashboard view.
- Exporting sanitized activity logs.

### 10.3 Application events

Display actual application-generated events:

- Login attempts.
- Session creation.
- Session expiration.
- Authorization decisions.
- Validation failures.
- Rate-limit events.
- Application exceptions.
- Administrative actions.

### 10.4 Visualization

Include:

- Request activity over time.
- HTTP status distribution.
- Response latency chart.
- Application event timeline.
- Most frequently accessed application modules.

Use Server-Sent Events or WebSockets for live updates.

### 10.5 Data integrity

All metrics must originate from actual runtime activity.

The observability dashboard must never:

- Generate artificial traffic.
- Fabricate security events.
- Simulate assessment findings.
- Assign speculative vulnerability classifications.
- Automatically interpret HTTP errors as vulnerabilities.
- Display predefined assessment outcomes.

Never record or display passwords, authentication tokens,
session cookies or sensitive request bodies.

Keep observability access restricted to the presenter.

## 11. ARTEX independence

ARTEX is an external application.

MapleTrust must not contain:

- ARTEX-specific business logic.
- ARTEX-specific API endpoints.
- Embedded assessment results.
- Predefined vulnerability reports.
- Artificial security scenarios.
- Hardcoded assessment responses.
- Automated remediation simulations.
- Scripted discovery sequences.
- Scanner-specific behaviour.

The application must operate identically regardless of which
authorized client interacts with it.

Assessment interpretation and reporting are outside the scope
of MapleTrust.

## 12. Environment isolation

The application must run inside a disposable local environment.

Requirements:

- Docker Compose orchestration.
- Localhost-only port bindings.
- Dedicated Docker networks.
- No publicly accessible services.
- No external financial integrations.
- No production credentials.
- No cloud dependencies.
- No real email delivery.
- No host Docker socket mounts.
- No privileged containers.
- Non-root containers where supported.
- Database accessible only through the internal network.
- Restricted outbound network connectivity at runtime.
- Dedicated disposable database volumes.

Separate the presenter observability interface from the
customer-facing application.

## 13. Environment management

Provide a Makefile with the following commands:

make setup

    Install prerequisites and initialize local configuration.

make build

    Build all Docker images.

make start

    Start the complete environment.

make stop

    Stop all application services.

make seed

    Populate the database with synthetic financial data.

make reset

    Recreate the disposable application database and restore
    the original deterministic dataset.

make test

    Execute automated tests.

make logs

    Stream application logs.

make status

    Display container health and application availability.

make demo

    Start the environment, initialize the database if necessary,
    verify service health and display the local application URLs.

make clean

    Remove project-specific disposable resources.

All destructive commands must be scoped exclusively to this
project's Docker resources.

## 14. Local service URLs

Use the following default configuration:

| Service                | URL                         |
|------------------------|-----------------------------|
| Banking application    | http://localhost:8080       |
| Backend API            | http://localhost:8080/api/v1|
| API documentation      | http://localhost:8080/docs  |
| Observability dashboard| http://localhost:3001       |
| Health check           | http://localhost:8080/health|

Make ports configurable through environment variables.

## 15. Automated testing

Implement automated tests covering:

- User authentication.
- Session expiration.
- Role-based authorization.
- Customer account ownership.
- Account balance consistency.
- Transfer processing.
- Transaction integrity.
- Concurrent financial operations.
- Payment processing.
- Document ownership.
- Support ticket permissions.
- Administrative permissions.
- Audit event generation.
- Observability metric accuracy.
- Sensitive data redaction.
- Database initialization.
- Environment reset.

Implement Playwright end-to-end tests for complete customer
and administrator journeys.

## 16. Documentation

Create the following documentation:

README.md

    Installation, configuration and quick-start instructions.

ARCHITECTURE.md

    Application components, database design, network topology
    and request lifecycle.

SECURITY.md

    Implemented security controls, isolation boundaries and
    environment limitations.

API.md

    API conventions, authentication and business resources.

OBSERVABILITY.md

    Logging architecture, event definitions and metrics.

DEMO-GUIDE.md

    Presenter instructions for starting the environment,
    demonstrating banking functionality, monitoring live
    application activity and resetting the environment.

TROUBLESHOOTING.md

    Common installation, networking, database and container
    startup problems.

## 17. Webinar presentation requirements

The application will be demonstrated during a 45-minute
professional cybersecurity webinar.

Optimize the experience for:

- Screen sharing at 1920x1080.
- Readable typography.
- High-contrast dashboard information.
- Smooth navigation.
- Fast application startup.
- Reliable environment resets.
- Clear runtime activity visualization.
- Minimal manual configuration.
- Independent operation without Internet connectivity
  after initial installation and image building.

The presenter should be able to switch between the banking
application, the observability dashboard and an independent
external assessment tool.

## 18. Acceptance criteria

The implementation is complete when:

- The environment starts successfully with make demo.
- Customers can authenticate.
- Administrators can authenticate.
- All banking features are functional.
- Financial transactions persist correctly.
- Documents are generated from actual database records.
- All navigation items work.
- All forms perform their intended operations.
- Application activity appears in the observability dashboard.
- Runtime metrics accurately reflect actual requests.
- The environment can be reset reliably.
- Automated tests pass.
- No external production services are required.
- No assessment findings are simulated or hardcoded.
- The application operates independently of ARTEX.

## 19. Codex execution instructions

Work autonomously until the application is complete.

Begin by creating an implementation plan.

Implement the project incrementally in the following order:

1. Repository structure and infrastructure.
2. Database schema and migrations.
3. Synthetic data generation.
4. Authentication and authorization.
5. Banking business services.
6. REST API.
7. Customer-facing frontend.
8. Administrative frontend.
9. Live observability dashboard.
10. Environment management commands.
11. Automated testing.
12. Documentation.
13. Full integration verification.

Do not stop after scaffolding.

Do not leave placeholder pages, nonfunctional buttons, mocked
services or unfinished business logic.

Run the application and verify its behaviour.

Execute automated tests and resolve implementation errors.

Inspect the rendered frontend and correct visual issues.

At completion, provide:

- Implementation summary.
- Architecture overview.
- Local application URLs.
- Instructions for retrieving demonstration credentials.
- Startup commands.
- Reset commands.
- Test results.
- Known limitations.
- Outstanding issues, if any.