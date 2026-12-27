FROM cc-lap2
USER root
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends chromium fonts-dejavu-core >/dev/null && rm -rf /var/lib/apt/lists/*
RUN mkdir -p /opt/tools && cd /opt/tools && npm init -y >/dev/null && npm install --silent playwright-core@1.49.1
COPY checks.js /usr/local/bin/check
COPY shot.js /usr/local/bin/shot
RUN chmod 755 /usr/local/bin/check /usr/local/bin/shot
USER node
