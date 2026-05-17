#!/usr/bin/env bash
# Uses actionlint (https://github.com/rhysd/actionlint)
actionlint .github/workflows/ci.yml .github/workflows/cd.yml
echo "PASS: workflow YAML valid"
