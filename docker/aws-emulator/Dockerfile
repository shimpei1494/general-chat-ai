# AWS Emulator（公式）のイメージ。AWSは公開イメージを配布していないため、
# ユーザーガイドの手順どおりにRPMから作る。
# https://docs.aws.amazon.com/emulator/latest/userguide/getting-started-docker.html
FROM public.ecr.aws/amazonlinux/amazonlinux:2023-minimal
# Apple siliconではaarch64、Intel/AMDではx86_64のパッケージを使う。
ARG TARGETARCH
RUN case "$TARGETARCH" in \
      arm64) echo aarch64 > /tmp/arch ;; \
      *) echo x86_64 > /tmp/arch ;; \
    esac
RUN curl -fsSL -o /tmp/aws-emulator.rpm \
      "https://downloads.aws.com/aws-emulator/packages/aws-emulator/LTS/latest/aws-emulator-$(cat /tmp/arch).rpm" \
    && rpm -i /tmp/aws-emulator.rpm && rm /tmp/aws-emulator.rpm /tmp/arch \
    && mkdir -p /home/emulator && chown 1000 /home/emulator
USER 1000
ENV HOME=/home/emulator EMULATOR_BIND_ADDRESS=0.0.0.0
ENTRYPOINT ["aws-emulator"]
