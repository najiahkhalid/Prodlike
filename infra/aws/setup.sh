#!/bin/bash
# Set up Prodlike on a fresh Ubuntu 24.04 EC2 instance (4 GB RAM; ports 80 and 443 open).
# Use as EC2 user data:
#   #!/bin/bash
#   apt-get update && apt-get install -y git
#   git clone -b chore/aws-deploy https://github.com/najiahkhalid/Prodlike /opt/prodlike
#   bash /opt/prodlike/infra/aws/setup.sh
# Progress: /var/log/prodlike-setup.log. Secrets are generated here and kept in /opt/prodlike/.env.
# Read docs/security.md first: the API controls Docker, so use a server with nothing else on it.
set -euo pipefail
exec > >(tee -a /var/log/prodlike-setup.log) 2>&1
cd "$(dirname "$0")/../.."

# Swap, so the image builds do not run out of memory.
if [ ! -f /swapfile ]; then
  fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y docker.io docker-compose-v2 docker-buildx curl openssl

# A free hostname for the public IP, so Caddy can get a real certificate.
if [ ! -f .env ]; then
  token=$(curl -sf -X PUT http://169.254.169.254/latest/api/token -H 'X-aws-ec2-metadata-token-ttl-seconds: 300')
  ip=$(curl -sf -H "X-aws-ec2-metadata-token: $token" http://169.254.169.254/latest/meta-data/public-ipv4)
  umask 077
  cat > .env <<ENV
SITE_ADDRESS=${ip//./-}.sslip.io
POSTGRES_PASSWORD=$(openssl rand -hex 24)
JWT_ACCESS_SECRET=$(openssl rand -hex 32)
ADMIN_EMAIL=admin@prodlike.local
ADMIN_PASSWORD=$(openssl rand -hex 16)
ENV
fi

# Sandbox images (same as `pnpm scenarios:build`, without needing Node on the server).
docker build -t prodlike/sandbox-base:node20 infra/sandbox-base
for dir in scenarios/*/; do
  slug=$(basename "$dir")
  docker build -f "${dir}image/Dockerfile" -t "prodlike/scenario-${slug}:latest" "$dir"
done

docker compose -f infra/docker-compose.yml -f infra/aws/docker-compose.aws.yml --env-file .env up -d --build
echo "PRODLIKE READY: https://$(grep ^SITE_ADDRESS= .env | cut -d= -f2)"
