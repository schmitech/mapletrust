# MapleTrust Financial — demonstration environment commands.
# Every command is scoped to this Compose project ("mapletrust").

SHELL := /bin/bash
COMPOSE := docker compose
PROJECT := mapletrust
-include .env
WEB_PORT ?= 8080
OBSERVABILITY_PORT ?= 3001
BIND_ADDRESS ?= 127.0.0.1
HOST := $(if $(filter 0.0.0.0,$(BIND_ADDRESS)),localhost,$(BIND_ADDRESS))

.DEFAULT_GOAL := help
.PHONY: help setup build start stop seed reset test test-api test-e2e logs status demo clean credentials urls

help: ## Show available commands
	@grep -E '^[a-z-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[1mmake %-12s\033[0m %s\n", $$1, $$2}'

setup: ## Check prerequisites and create .env with locally generated credentials
	@./scripts/setup.sh

build: .env ## Build all Docker images (including test images)
	$(COMPOSE) --profile test build

start: .env ## Start the complete environment
	$(COMPOSE) up -d --wait db api web observability
	@$(MAKE) --no-print-directory urls

stop: ## Stop all application services (data is kept)
	$(COMPOSE) --profile test stop

seed: .env ## Populate the database with synthetic data (if it is empty)
	$(COMPOSE) up -d --wait db
	$(COMPOSE) run --rm --no-deps --entrypoint "" api sh -c "python -m app.cli wait-db && python -m app.cli migrate && python -m app.cli seed"

reset: .env ## Recreate the database and restore the original deterministic dataset
	@echo "Resetting the MapleTrust database (project: $(PROJECT))…"
	$(COMPOSE) stop api web observability
	$(COMPOSE) up -d --wait db
	$(COMPOSE) run --rm --no-deps --entrypoint "" api python -m app.cli reset
	$(COMPOSE) up -d --wait api web observability
	@echo "✓ Environment reset. Sessions, telemetry and rate-limit counters start fresh."

test: test-api test-e2e ## Run backend (pytest) and end-to-end (Playwright) tests

test-api: .env ## Run backend tests against an isolated test database
	$(COMPOSE) up -d --wait db
	$(COMPOSE) --profile test run --rm api-tests

test-e2e: .env ## Run Playwright end-to-end tests against the running stack
	$(COMPOSE) up -d --wait db api web observability
	$(COMPOSE) --profile test run --rm e2e

logs: ## Stream application logs
	$(COMPOSE) logs -f --tail=100 api web observability

status: ## Show container health and application availability
	@$(COMPOSE) ps --format "table {{.Service}}\t{{.State}}\t{{.Status}}\t{{.Ports}}"
	@echo
	@./scripts/status.sh "$(HOST)" "$(WEB_PORT)" "$(OBSERVABILITY_PORT)"

demo: .env ## Start everything, initialise data if needed, verify health and show URLs
	$(COMPOSE) up -d --build --wait db api web observability
	@./scripts/status.sh "$(HOST)" "$(WEB_PORT)" "$(OBSERVABILITY_PORT)"
	@$(MAKE) --no-print-directory urls
	@echo "  Credentials:      make credentials"

urls: ## Print local service URLs
	@echo
	@echo "  Banking application:      http://$(HOST):$(WEB_PORT)"
	@echo "  Backend API:              http://$(HOST):$(WEB_PORT)/api/v1"
	@echo "  API documentation:        http://$(HOST):$(WEB_PORT)/docs"
	@echo "  Health check:             http://$(HOST):$(WEB_PORT)/health"
	@echo "  Observability dashboard:  http://$(HOST):$(OBSERVABILITY_PORT)"
	@echo

credentials: .env ## Print the locally generated demonstration credentials
	@echo
	@echo "  Customer portal (http://$(HOST):$(WEB_PORT)/login)"
	@echo "    alex.morgan@example.com      $(DEMO_CUSTOMER_PASSWORD)"
	@echo "    priya.shah@example.com       $(DEMO_CUSTOMER_PASSWORD)"
	@echo "  Administrator portal (http://$(HOST):$(WEB_PORT)/admin/login)"
	@echo "    jordan.ellis@mapletrust.example  $(DEMO_ADMIN_PASSWORD)"
	@echo "    samira.chen@mapletrust.example   $(DEMO_ADMIN_PASSWORD)"
	@echo "  Observability presenter password (http://$(HOST):$(OBSERVABILITY_PORT))"
	@echo "    $(OBSERVABILITY_PASSWORD)"
	@echo

clean: ## Remove this project's containers, networks, volumes and images
	$(COMPOSE) --profile test down --volumes --remove-orphans
	@docker image rm mapletrust-api:latest mapletrust-web:latest mapletrust-observability:latest mapletrust-e2e:latest 2>/dev/null || true
	@echo "✓ Removed project-specific Docker resources. Your .env file was kept."

.env:
	@./scripts/setup.sh
