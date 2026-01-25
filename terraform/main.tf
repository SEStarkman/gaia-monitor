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

# -----------------------------------------------------------------------------
# CLOUD BUILD TRIGGER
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
