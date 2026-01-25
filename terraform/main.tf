# GAIA Monitor Infrastructure
#
# Sets up:
# - GCS bucket for static hosting
# - Workload Identity Federation for GitHub Actions
# - Cloud Build trigger for frontend deployment
#
# Usage:
#   cd terraform
#   terraform init
#   terraform plan -var="gcp_project_id=YOUR_PROJECT"
#   terraform apply -var="gcp_project_id=YOUR_PROJECT"

terraform {
  required_version = ">= 1.0"

  backend "gcs" {
    bucket = "gaia-16-terraform-state"
    prefix = "gaia-monitor"
  }

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.0"
    }
  }
}

# -----------------------------------------------------------------------------
# VARIABLES
# -----------------------------------------------------------------------------

variable "gcp_project_id" {
  description = "Your GCP project ID"
  type        = string
}

variable "github_repo" {
  description = "GitHub repo in format 'owner/repo'"
  type        = string
  default     = "SEStarkman/gaia-monitor"
}

variable "region" {
  description = "GCP region"
  type        = string
  default     = "us-central1"
}

variable "domain" {
  description = "Custom domain for the monitor (optional)"
  type        = string
  default     = ""
}

# -----------------------------------------------------------------------------
# PROVIDER
# -----------------------------------------------------------------------------

provider "google" {
  project = var.gcp_project_id
  region  = var.region
}

# -----------------------------------------------------------------------------
# ENABLE APIS
# -----------------------------------------------------------------------------

resource "google_project_service" "storage" {
  service            = "storage.googleapis.com"
  disable_on_destroy = false
}

resource "google_project_service" "cloudbuild" {
  service            = "cloudbuild.googleapis.com"
  disable_on_destroy = false
}

resource "google_project_service" "iam" {
  service            = "iam.googleapis.com"
  disable_on_destroy = false
}

resource "google_project_service" "iamcredentials" {
  service            = "iamcredentials.googleapis.com"
  disable_on_destroy = false
}

# -----------------------------------------------------------------------------
# STATIC HOSTING BUCKET
# -----------------------------------------------------------------------------

resource "google_storage_bucket" "frontend" {
  name          = "${var.gcp_project_id}-gaia-monitor"
  location      = var.region
  force_destroy = false

  uniform_bucket_level_access = true

  website {
    main_page_suffix = "index.html"
    not_found_page   = "index.html"  # SPA routing
  }

  cors {
    origin          = ["*"]
    method          = ["GET", "HEAD"]
    response_header = ["Content-Type"]
    max_age_seconds = 3600
  }

  depends_on = [google_project_service.storage]
}

# Make bucket publicly readable
resource "google_storage_bucket_iam_member" "public_read" {
  bucket = google_storage_bucket.frontend.name
  role   = "roles/storage.objectViewer"
  member = "allUsers"
}

# -----------------------------------------------------------------------------
# WORKLOAD IDENTITY FEDERATION (GitHub → GCP auth)
# -----------------------------------------------------------------------------

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "gaia-monitor-github"
  display_name              = "GAIA Monitor GitHub Actions"
  description               = "Identity pool for GitHub Actions"

  depends_on = [google_project_service.iam]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github-provider"
  display_name                       = "GitHub Provider"

  attribute_mapping = {
    "google.subject"       = "assertion.sub"
    "attribute.actor"      = "assertion.actor"
    "attribute.repository" = "assertion.repository"
  }

  attribute_condition = "assertion.repository == '${var.github_repo}'"

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

# -----------------------------------------------------------------------------
# SERVICE ACCOUNT (for GitHub Actions & Cloud Build)
# -----------------------------------------------------------------------------

resource "google_service_account" "deployer" {
  account_id   = "gaia-monitor-deployer"
  display_name = "GAIA Monitor Deployer"
  description  = "Service account for deploying GAIA Monitor"
}

# Allow GitHub Actions to impersonate this service account
resource "google_service_account_iam_member" "github_impersonate" {
  service_account_id = google_service_account.deployer.name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${var.github_repo}"
}

# Allow service account to upload to the bucket
resource "google_storage_bucket_iam_member" "deployer_write" {
  bucket = google_storage_bucket.frontend.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.deployer.email}"
}

# Allow service account to trigger Cloud Build
resource "google_project_iam_member" "deployer_cloudbuild" {
  project = var.gcp_project_id
  role    = "roles/cloudbuild.builds.editor"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Allow service account to view logs
resource "google_project_iam_member" "deployer_logs" {
  project = var.gcp_project_id
  role    = "roles/logging.viewer"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Allow service account to access terraform state bucket
resource "google_storage_bucket_iam_member" "deployer_state_read" {
  bucket = "gaia-16-terraform-state"
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.deployer.email}"
}

# -----------------------------------------------------------------------------
# TERRAFORM CI PERMISSIONS
# The deployer SA needs these to run terraform in CI
# -----------------------------------------------------------------------------

# View enabled APIs
resource "google_project_iam_member" "deployer_serviceusage" {
  project = var.gcp_project_id
  role    = "roles/serviceusage.serviceUsageViewer"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Manage storage buckets (for frontend bucket)
resource "google_project_iam_member" "deployer_storage_admin" {
  project = var.gcp_project_id
  role    = "roles/storage.admin"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Manage IAM bindings (for WIF and service account permissions)
resource "google_project_iam_member" "deployer_iam_admin" {
  project = var.gcp_project_id
  role    = "roles/iam.securityAdmin"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Manage service accounts
resource "google_project_iam_member" "deployer_sa_admin" {
  project = var.gcp_project_id
  role    = "roles/iam.serviceAccountAdmin"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Manage workload identity pools
resource "google_project_iam_member" "deployer_wif_admin" {
  project = var.gcp_project_id
  role    = "roles/iam.workloadIdentityPoolAdmin"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Use GCP services (required for Cloud Build submit)
resource "google_project_iam_member" "deployer_serviceusage_consumer" {
  project = var.gcp_project_id
  role    = "roles/serviceusage.serviceUsageConsumer"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Manage Artifact Registry repositories
resource "google_project_iam_member" "deployer_artifactregistry_admin" {
  project = var.gcp_project_id
  role    = "roles/artifactregistry.admin"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Manage Firestore databases
resource "google_project_iam_member" "deployer_datastore_owner" {
  project = var.gcp_project_id
  role    = "roles/datastore.owner"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Manage Cloud Build triggers
resource "google_project_iam_member" "deployer_cloudbuild_admin" {
  project = var.gcp_project_id
  role    = "roles/cloudbuild.builds.builder"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# -----------------------------------------------------------------------------
# ENABLE ADDITIONAL APIS (Backend)
# -----------------------------------------------------------------------------

resource "google_project_service" "run" {
  service            = "run.googleapis.com"
  disable_on_destroy = false
}

resource "google_project_service" "firestore" {
  service            = "firestore.googleapis.com"
  disable_on_destroy = false
}

resource "google_project_service" "artifactregistry" {
  service            = "artifactregistry.googleapis.com"
  disable_on_destroy = false
}

# -----------------------------------------------------------------------------
# ARTIFACT REGISTRY (for Docker images)
# -----------------------------------------------------------------------------

resource "google_artifact_registry_repository" "gaia_monitor" {
  location      = var.region
  repository_id = "gaia-monitor"
  description   = "Docker images for GAIA Monitor"
  format        = "DOCKER"

  depends_on = [google_project_service.artifactregistry]
}

# -----------------------------------------------------------------------------
# FIRESTORE DATABASE
# The (default) database already exists in this project.
# Backend will use it directly - no terraform management needed.
# -----------------------------------------------------------------------------

# -----------------------------------------------------------------------------
# CLOUD RUN SERVICE (Backend API)
# -----------------------------------------------------------------------------

resource "google_cloud_run_v2_service" "backend" {
  name     = "gaia-monitor-api"
  location = var.region
  ingress  = "INGRESS_TRAFFIC_ALL"

  template {
    containers {
      # Use placeholder image for initial deployment - Cloud Build will update this
      image = "gcr.io/cloudrun/hello"

      ports {
        container_port = 8080
      }

      env {
        name  = "GCP_PROJECT"
        value = var.gcp_project_id
      }

      resources {
        limits = {
          cpu    = "1"
          memory = "512Mi"
        }
      }
    }

    scaling {
      min_instance_count = 0
      max_instance_count = 2
    }

    service_account = google_service_account.backend_runner.email
  }

  depends_on = [
    google_project_service.run,
    google_artifact_registry_repository.gaia_monitor
  ]

  lifecycle {
    ignore_changes = [
      template[0].containers[0].image,  # Managed by Cloud Build
    ]
  }
}

# Make Cloud Run service publicly accessible
resource "google_cloud_run_v2_service_iam_member" "public" {
  project  = var.gcp_project_id
  location = var.region
  name     = google_cloud_run_v2_service.backend.name
  role     = "roles/run.invoker"
  member   = "allUsers"
}

# -----------------------------------------------------------------------------
# BACKEND SERVICE ACCOUNT (for Cloud Run)
# -----------------------------------------------------------------------------

resource "google_service_account" "backend_runner" {
  account_id   = "gaia-monitor-backend"
  display_name = "GAIA Monitor Backend"
  description  = "Service account for GAIA Monitor Cloud Run service"
}

# Allow backend to access Firestore
resource "google_project_iam_member" "backend_firestore" {
  project = var.gcp_project_id
  role    = "roles/datastore.user"
  member  = "serviceAccount:${google_service_account.backend_runner.email}"
}

# Allow backend to access BigQuery (for analytics)
resource "google_project_iam_member" "backend_bigquery" {
  project = var.gcp_project_id
  role    = "roles/bigquery.dataViewer"
  member  = "serviceAccount:${google_service_account.backend_runner.email}"
}

# -----------------------------------------------------------------------------
# DEPLOYER PERMISSIONS (Additional for backend)
# -----------------------------------------------------------------------------

# Allow deployer to push to Artifact Registry
resource "google_artifact_registry_repository_iam_member" "deployer_push" {
  project    = var.gcp_project_id
  location   = var.region
  repository = google_artifact_registry_repository.gaia_monitor.name
  role       = "roles/artifactregistry.writer"
  member     = "serviceAccount:${google_service_account.deployer.email}"
}

# Allow deployer to deploy to Cloud Run
resource "google_project_iam_member" "deployer_run" {
  project = var.gcp_project_id
  role    = "roles/run.developer"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Allow deployer to read Cloud Run services (for getting backend URL during frontend build)
resource "google_project_iam_member" "deployer_run_viewer" {
  project = var.gcp_project_id
  role    = "roles/run.viewer"
  member  = "serviceAccount:${google_service_account.deployer.email}"
}

# Allow deployer to act as the backend service account
resource "google_service_account_iam_member" "deployer_act_as_backend" {
  service_account_id = google_service_account.backend_runner.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.deployer.email}"
}

# Allow deployer to act as itself (for Cloud Build triggers)
resource "google_service_account_iam_member" "deployer_act_as_self" {
  service_account_id = google_service_account.deployer.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.deployer.email}"
}

# -----------------------------------------------------------------------------
# CLOUD BUILD TRIGGERS
# -----------------------------------------------------------------------------

resource "google_cloudbuild_trigger" "frontend" {
  name        = "gaia-monitor-frontend"
  description = "Build and deploy GAIA Monitor frontend"

  github {
    owner = split("/", var.github_repo)[0]
    name  = split("/", var.github_repo)[1]

    push {
      branch = "^master$"
    }
  }

  included_files = ["frontend/**"]

  filename = "frontend/cloudbuild.yaml"

  substitutions = {
    _BUCKET_NAME = google_storage_bucket.frontend.name
    _REGION      = var.region
  }

  service_account = google_service_account.deployer.id

  depends_on = [google_project_service.cloudbuild]
}

resource "google_cloudbuild_trigger" "backend" {
  name        = "gaia-monitor-backend"
  description = "Build and deploy GAIA Monitor backend API"

  github {
    owner = split("/", var.github_repo)[0]
    name  = split("/", var.github_repo)[1]

    push {
      branch = "^master$"
    }
  }

  included_files = ["backend/**"]

  filename = "backend/cloudbuild.yaml"

  substitutions = {
    _REGION         = var.region
    _SERVICE_NAME   = google_cloud_run_v2_service.backend.name
    _REPOSITORY     = google_artifact_registry_repository.gaia_monitor.name
  }

  service_account = google_service_account.deployer.id

  depends_on = [google_project_service.cloudbuild]
}

# -----------------------------------------------------------------------------
# OUTPUTS
# -----------------------------------------------------------------------------

output "website_url" {
  description = "Public URL for the monitor dashboard"
  value       = "https://storage.googleapis.com/${google_storage_bucket.frontend.name}/index.html"
}

output "api_url" {
  description = "Backend API URL"
  value       = google_cloud_run_v2_service.backend.uri
}

output "bucket_name" {
  description = "GCS bucket name"
  value       = google_storage_bucket.frontend.name
}

output "workload_identity_provider" {
  description = "Workload Identity Provider (for GitHub Actions)"
  value       = google_iam_workload_identity_pool_provider.github.name
}

output "service_account_email" {
  description = "Service account email (for GitHub Actions)"
  value       = google_service_account.deployer.email
}

output "next_steps" {
  description = "Setup instructions"
  value       = <<-EOT

    ============================================================
    SETUP COMPLETE
    ============================================================

    1. Add these GitHub repository secrets:
       GCP_PROJECT_ID: ${var.gcp_project_id}
       GCP_WORKLOAD_IDENTITY_PROVIDER: ${google_iam_workload_identity_pool_provider.github.name}
       GCP_SERVICE_ACCOUNT: ${google_service_account.deployer.email}

    2. Push to master to trigger deployment

    3. Access the dashboard at:
       ${google_storage_bucket.frontend.url}

    ============================================================
  EOT
}
