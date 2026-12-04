import fsPromises from 'fs/promises';
import path from 'path';

export interface DockerScriptsOptions {
  postgres?: boolean;
  redis?: boolean;
}

const DOCKER_SH_TEMPLATE = `#!/usr/bin/env bash
set -euo pipefail

# Resolve repository root regardless of current working directory
SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

COMPOSE_FILE="docker/docker-compose.yml"
ENV_FILE="docker/.env"
if [[ ! -f "$ENV_FILE" && -f ".env" ]]; then
  ENV_FILE=".env"
fi
COMPOSE=(docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE")

# ANSI colors & symbols (Clack / Morax CLI style)
RESET=$'\\033[0m'
BOLD=$'\\033[1m'
DIM=$'\\033[2m'
RED=$'\\033[31m'
GREEN=$'\\033[32m'
YELLOW=$'\\033[33m'
BLUE=$'\\033[38;5;39m'
PURPLE=$'\\033[38;5;135m'
CYAN=$'\\033[36m'
WHITE=$'\\033[97m'

SYM_BAR="\${DIM}â”‚\${RESET}"
SYM_ACTIVE_BAR="\${BLUE}â”‚\${RESET}"
SYM_ACTIVE_END="\${BLUE}â””\${RESET}"
SYM_END="\${DIM}â””\${RESET}"
SYM_CHECK="\${PURPLE}âœ”\${RESET}"
SYM_CROSS="\${RED}âœ–\${RESET}"
SYM_DIAMOND_DONE="\${GREEN}â—‡\${RESET}"
SYM_DIAMOND_ACTIVE="\${BLUE}â—†\${RESET}"
SYM_RADIO_ON="\${GREEN}â—\${RESET}"
SYM_RADIO_OFF="\${DIM}â—‹\${RESET}"

CURSOR_HIDDEN=0

cleanup() {
  if [[ "$CURSOR_HIDDEN" -eq 1 ]]; then
    printf '\\033[?25h' >&2 || true
    CURSOR_HIDDEN=0
  fi
}

on_interrupt() {
  cleanup
  printf '\\n%s  %sOperation cancelled.%s\\n' "$SYM_END" "$DIM" "$RESET" >&2
  exit 130
}

trap cleanup EXIT
trap on_interrupt INT TERM

hide_cursor() {
  printf '\\033[?25l'
  CURSOR_HIDDEN=1
}

show_cursor() {
  printf '\\033[?25h'
  CURSOR_HIDDEN=0
}

print_rail() {
  printf '%s\\n' "$SYM_BAR"
}

print_success() {
  printf '%s  %s%sSuccess: %s%s\\n' "$SYM_DIAMOND_DONE" "$SYM_CHECK" "$GREEN" "$1" "$RESET"
}

print_error() {
  printf '%s  %s %s%s%s\\n' "$SYM_END" "$SYM_CROSS" "$RED" "$1" "$RESET" >&2
}

start_docker_daemon() {
  printf '%s Docker daemon is not running. Starting Docker Desktop...%s\\n' "$YELLOW" "$RESET"

  if docker desktop version >/dev/null 2>&1; then
    docker desktop start
    return $?
  fi

  if command -v systemctl >/dev/null 2>&1; then
    systemctl start docker >/dev/null 2>&1 || sudo systemctl start docker >/dev/null 2>&1
    return $?
  fi

  return 1
}

preflight_checks() {
  printf '%sPreflight checks.%s\\n' "$SYM_CHECK" "$RESET"

  if ! command -v docker >/dev/null 2>&1; then
    printf '%s Docker CLI not found in PATH.\\n' "$SYM_CROSS" >&2
    exit 1
  fi

  local docker_ver
  docker_ver="$(docker --version 2>/dev/null | sed -E 's/.*version ([^,]+).*/\\1/' || echo 'unknown')"
  printf '%sVerifying Docker installation. Found %sv%s%s.\\n' "$SYM_CHECK" "$CYAN" "$docker_ver" "$RESET"

  if ! docker compose version >/dev/null 2>&1; then
    printf '%s Docker Compose v2 plugin not available.\\n' "$SYM_CROSS" >&2
    exit 1
  fi

  local compose_ver
  compose_ver="$(docker compose version --short 2>/dev/null || echo 'unknown')"
  printf '%sVerifying Docker Compose. Found %sv%s%s.\\n' "$SYM_CHECK" "$CYAN" "$compose_ver" "$RESET"

  if ! docker info >/dev/null 2>&1; then
    if ! start_docker_daemon; then
      printf '%s Docker daemon is not running. Start Docker Desktop/daemon and retry.\\n' "$SYM_CROSS" >&2
      exit 1
    fi
  fi
  printf '%sVerifying Docker daemon. %sRunning%s.\\n' "$SYM_CHECK" "$CYAN" "$RESET"

  if [[ ! -f "$COMPOSE_FILE" ]]; then
    printf '%s Missing compose file: %s\\n' "$SYM_CROSS" "$COMPOSE_FILE" >&2
    exit 1
  fi
  printf '%sVerifying Compose file. Found %s%s%s.\\n' "$SYM_CHECK" "$CYAN" "$COMPOSE_FILE" "$RESET"

  if [[ ! -f "$ENV_FILE" ]]; then
    printf '%s Missing env file: %s\\n' "$SYM_CROSS" "$ENV_FILE" >&2
    exit 1
  fi
  printf '%sVerifying environment file. Found %s%s%s.\\n' "$SYM_CHECK" "$CYAN" "$ENV_FILE" "$RESET"
}

# Interactive radio selector styled like @clack/prompts
# Usage: select_option "Prompt title" selected_var "label|desc" ...
select_option() {
  local title="$1"
  local out_var="$2"
  shift 2
  local items=("$@")
  local count="\${#items[@]}"
  local idx=0
  local rendered=0
  local total_lines=$((count + 2))

  hide_cursor

  render_menu() {
    if [[ "$rendered" -eq 1 ]]; then
      printf '\\033[%dA' "$total_lines"
    fi
    printf '\\033[2K%s  %s%s%s\\n' "$SYM_DIAMOND_ACTIVE" "$BOLD" "$title" "$RESET"
    local i label desc
    for ((i = 0; i < count; i++)); do
      label="\${items[$i]%%|*}"
      desc="\${items[$i]#*|}"
      if [[ "$i" -eq "$idx" ]]; then
        printf '\\033[2K%s  %s %s%s%s %s(%s)%s\\n' \\
          "$SYM_ACTIVE_BAR" "$SYM_RADIO_ON" "$BOLD$WHITE" "$label" "$RESET" "$DIM" "$desc" "$RESET"
      else
        printf '\\033[2K%s  %s %s%s (%s)%s\\n' \\
          "$SYM_ACTIVE_BAR" "$SYM_RADIO_OFF" "$DIM" "$label" "$desc" "$RESET"
      fi
    done
    printf '\\033[2K%s  %sâ†‘/â†“ to navigate â€¢ Enter: confirm%s\\n' "$SYM_ACTIVE_END" "$DIM" "$RESET"
    rendered=1
  }

  render_menu

  local key seq
  while true; do
    IFS= read -rsn1 key
    if [[ "$key" == "" ]]; then
      break
    elif [[ "$key" == $'\\x1b' ]]; then
      IFS= read -rsn2 -t 0.1 seq || seq=""
      case "$seq" in
        "[A") idx=$(((idx - 1 + count) % count)) ;;
        "[B") idx=$(((idx + 1) % count)) ;;
      esac
      render_menu
    elif [[ "$key" == "k" || "$key" == "K" ]]; then
      idx=$(((idx - 1 + count) % count))
      render_menu
    elif [[ "$key" == "j" || "$key" == "J" ]]; then
      idx=$(((idx + 1) % count))
      render_menu
    elif [[ "$key" == "q" || "$key" == "Q" ]]; then
      printf '\\033[%dA\\033[J' "$total_lines"
      show_cursor
      printf '%s  %sCancelled.%s\\n' "$SYM_END" "$DIM" "$RESET"
      exit 0
    fi
  done

  local chosen_label="\${items[$idx]%%|*}"
  printf '\\033[%dA\\033[J' "$total_lines"
  printf '%s  %s%s%s\\n' "$SYM_DIAMOND_DONE" "$BOLD" "$title" "$RESET"
  printf '%s  %s%s%s\\n' "$SYM_BAR" "$DIM" "$chosen_label" "$RESET"
  show_cursor

  printf -v "$out_var" '%s' "$chosen_label"
}

# Interactive yes/no confirmation styled like @clack/prompts
# Usage: confirm_prompt "Question?" default(y|n) out_var
confirm_prompt() {
  local title="$1"
  local default_ans="\${2:-n}"
  local out_var="$3"
  local choice="$default_ans"
  local rendered=0
  local total_lines=3

  hide_cursor

  render_confirm() {
    if [[ "$rendered" -eq 1 ]]; then
      printf '\\033[%dA' "$total_lines"
    fi
    printf '\\033[2K%s  %s%s%s\\n' "$SYM_DIAMOND_ACTIVE" "$BOLD" "$title" "$RESET"
    if [[ "$choice" == "y" ]]; then
      printf '\\033[2K%s  %s %sYes%s  /  %s %sNo%s\\n' \\
        "$SYM_ACTIVE_BAR" "$SYM_RADIO_ON" "$BOLD$WHITE" "$RESET" "$SYM_RADIO_OFF" "$DIM" "$RESET"
    else
      printf '\\033[2K%s  %s %sYes%s  /  %s %sNo%s\\n' \\
        "$SYM_ACTIVE_BAR" "$SYM_RADIO_OFF" "$DIM" "$RESET" "$SYM_RADIO_ON" "$BOLD$WHITE" "$RESET"
    fi
    printf '\\033[2K%s  %sâ†/â†’ to toggle â€¢ Enter: confirm%s\\n' "$SYM_ACTIVE_END" "$DIM" "$RESET"
    rendered=1
  }

  render_confirm

  local key seq
  while true; do
    IFS= read -rsn1 key
    if [[ "$key" == "" ]]; then
      break
    elif [[ "$key" == "y" || "$key" == "Y" ]]; then
      choice="y"
      render_confirm
    elif [[ "$key" == "n" || "$key" == "N" ]]; then
      choice="n"
      render_confirm
    elif [[ "$key" == $'\\x1b' ]]; then
      IFS= read -rsn2 -t 0.1 seq || seq=""
      case "$seq" in
        "[C"|"[D"|"[A"|"[B")
          if [[ "$choice" == "y" ]]; then choice="n"; else choice="y"; fi
          render_confirm
          ;;
      esac
    elif [[ "$key" == "q" || "$key" == "Q" ]]; then
      choice="n"
      break
    fi
  done

  local label="No"
  [[ "$choice" == "y" ]] && label="Yes"
  printf '\\033[%dA\\033[J' "$total_lines"
  printf '%s  %s%s%s\\n' "$SYM_DIAMOND_DONE" "$BOLD" "$title" "$RESET"
  printf '%s  %s%s%s\\n' "$SYM_BAR" "$DIM" "$label" "$RESET"
  show_cursor

  printf -v "$out_var" '%s' "$choice"
}

# Run a command with an inline Clack-style spinner and capture output
run_with_spinner() {
  local message="$1"
  shift
  local log_file
  log_file="$(mktemp)"

  hide_cursor
  "$@" >"$log_file" 2>&1 &
  local pid=$!
  local frames=('â—’' 'â—' 'â—“' 'â—‘')
  local i=0

  while kill -0 "$pid" 2>/dev/null; do
    printf '\\r\\033[2K%s%s%s  %s' "$PURPLE" "\${frames[$((i % 4))]}" "$RESET" "$message"
    i=$((i + 1))
    sleep 0.1
  done

  local status=0
  wait "$pid" || status=$?
  printf '\\r\\033[2K'
  show_cursor

  if [[ "$status" -ne 0 ]]; then
    print_error "$message failed (exit code $status)"
    if [[ -s "$log_file" ]]; then
      while IFS= read -r line; do
        printf '%s  %s%s%s\\n' "$SYM_BAR" "$DIM" "$line" "$RESET" >&2
      done <"$log_file"
    fi
    rm -f "$log_file"
    return "$status"
  fi

  rm -f "$log_file"
  return 0
}

show_status_summary() {
  local profile="$1"
  local rows
  rows="$("\${COMPOSE[@]}" --profile "$profile" ps --format '{{.Name}}|{{.State}}|{{.Status}}|{{.Ports}}' 2>/dev/null || true)"
  if [[ -z "$rows" ]]; then
    printf '%s  %sNo active containers for profile "%s".%s\\n' "$SYM_END" "$DIM" "$profile" "$RESET"
    return
  fi
  while IFS='|' read -r cname cstate cstatus cports; do
    [[ -z "$cname" ]] && continue
    local color="$CYAN"
    [[ "$cstate" != "running" ]] && color="$YELLOW"
    printf '%s  %s%s%s %s(%s)%s %s%s%s\\n' \\
      "$SYM_BAR" "$BOLD" "$cname" "$RESET" "$color" "$cstatus" "$RESET" "$DIM" "$cports" "$RESET"
  done <<< "$rows"
  printf '%s  %sDone.%s\\n' "$SYM_END" "$DIM" "$RESET"
}

execute_action() {
  local action="$1"
  local profile="$2"
  local auto_yes="\${3:-0}"

  case "$action" in
    up)
      run_with_spinner "Starting $profile containers..." \\
        "\${COMPOSE[@]}" --profile "$profile" up -d
      print_success "Started $profile containers"
      show_status_summary "$profile"
      ;;
    down)
      run_with_spinner "Stopping and removing $profile containers..." \\
        "\${COMPOSE[@]}" --profile "$profile" down
      print_success "Stopped and removed $profile containers"
      show_status_summary "$profile"
      ;;
    stop)
      run_with_spinner "Stopping $profile containers..." \\
        "\${COMPOSE[@]}" --profile "$profile" stop
      print_success "Stopped $profile containers (volumes and containers preserved)"
      show_status_summary "$profile"
      ;;
    reset)
      if [[ "$auto_yes" -ne 1 && -t 0 && -t 1 ]]; then
        local confirm=""
        confirm_prompt "Reset $profile? This deletes containers and database/cache volumes." "n" confirm
        if [[ "$confirm" != "y" ]]; then
          printf '%s  %sReset aborted.%s\\n' "$SYM_END" "$DIM" "$RESET"
          return 0
        fi
      fi
      run_with_spinner "Removing $profile containers and volumes..." \\
        "\${COMPOSE[@]}" --profile "$profile" down -v --remove-orphans
      print_success "Removed $profile containers and volumes"
      run_with_spinner "Recreating fresh $profile containers..." \\
        "\${COMPOSE[@]}" --profile "$profile" up -d
      print_success "Recreated fresh $profile containers"
      show_status_summary "$profile"
      ;;
    *)
      print_error "Unknown action: $action (expected: up, down, stop, reset)"
      exit 1
      ;;
  esac
}

validate_profile() {
  case "$1" in
    infra|postgres|redis) ;;
    *)
      print_error "Unknown target: $1 (expected: infra, postgres, redis)"
      exit 1
      ;;
  esac
}

print_usage() {
  print_rail
  printf '%s  %sUsage:%s\\n' "$SYM_DIAMOND_DONE" "$BOLD" "$RESET"
  printf '%s  ./scripts/docker.sh                          %s# Interactive Docker CLI%s\\n' "$SYM_BAR" "$DIM" "$RESET"
  printf '%s  ./scripts/docker.sh <action> [target] [-y]   %s# action: up|down|stop|reset, target: infra|postgres|redis%s\\n' "$SYM_BAR" "$DIM" "$RESET"
  printf '%s  ./scripts/docker.sh <target>-<action>        %s# Legacy alias (e.g. infra-up, postgres-down)%s\\n' "$SYM_END" "$DIM" "$RESET"
}

main() {
  preflight_checks

  local arg1="\${1:-}"
  local arg2="\${2:-}"
  local arg3="\${3:-}"
  local auto_yes=0

  if [[ "$arg2" == "-y" || "$arg2" == "--yes" ]]; then
    auto_yes=1
    arg2=""
  elif [[ "$arg3" == "-y" || "$arg3" == "--yes" ]]; then
    auto_yes=1
  fi

  # Interactive mode when no arguments are passed
  if [[ -z "$arg1" ]]; then
    if [[ ! -t 0 || ! -t 1 ]]; then
      print_usage
      exit 1
    fi

    print_rail
    local action=""
    select_option "Which Docker action would you like to run?" action \\
      "up|Start containers in detached mode" \\
      "down|Stop and remove containers & networks" \\
      "stop|Stop containers without removing them" \\
      "reset|Wipe containers & volumes, then recreate fresh"

    print_rail
    local target=""
    select_option "Which service profile do you want to target?" target \\
      "infra|PostgreSQL + Redis" \\
      "postgres|PostgreSQL only" \\
      "redis|Redis only"

    print_rail
    execute_action "$action" "$target" "$auto_yes"
    exit 0
  fi

  case "$arg1" in
    -h|--help|help)
      print_usage
      exit 0
      ;;
    up|down|stop|reset)
      local target="\${arg2:-infra}"
      validate_profile "$target"
      print_rail
      printf '%s  %sAction:%s %s%s%s (%s%s%s)\\n' \\
        "$SYM_DIAMOND_DONE" "$BOLD" "$RESET" "$CYAN" "$arg1" "$RESET" "$DIM" "$target" "$RESET"
      print_rail
      execute_action "$arg1" "$target" "$auto_yes"
      ;;
    infra-up|infra-down|infra-stop|infra-reset|postgres-up|postgres-down|postgres-stop|postgres-reset|redis-up|redis-down|redis-stop|redis-reset)
      local target="\${arg1%%-*}"
      local action="\${arg1#*-}"
      print_rail
      printf '%s  %sAction:%s %s%s%s (%s%s%s)\\n' \\
        "$SYM_DIAMOND_DONE" "$BOLD" "$RESET" "$CYAN" "$action" "$RESET" "$DIM" "$target" "$RESET"
      print_rail
      execute_action "$action" "$target" "$auto_yes"
      ;;
    *)
      print_error "Unknown command: $arg1"
      print_usage
      exit 1
      ;;
  esac
}

main "$@"
`;

export async function setupDockerScripts(
  projectPath: string,
  _options: DockerScriptsOptions = {},
) {
  const scriptsDir = path.join(projectPath, 'scripts');
  await fsPromises.mkdir(scriptsDir, { recursive: true });

  await fsPromises.writeFile(
    path.join(scriptsDir, 'docker.sh'),
    DOCKER_SH_TEMPLATE,
    { encoding: 'utf8', mode: 0o755 },
  );
}

export async function setupGoodCommandsScript(
  projectPath: string,
  projectName = 'project-name',
) {
  const scriptsDir = path.join(projectPath, 'scripts');
  await fsPromises.mkdir(scriptsDir, { recursive: true });

  const content = [
    '# Remove root, apps, and packages node_modules',
    'pnpm dlx rimraf node_modules apps/*/node_modules packages/*/node_modules',
    '',
    '# Build server in production mode',
    'pnpm --filter server run build',
    '',
    '# Start the server using pm2 using node runtime in production mode',
    `pm2 start dist/index.js --name "${projectName}-server"`,
    '',
    '# Start the server using pm2 using bun runtime in production mode',
    `pm2 start dist/index.js --name "${projectName}-server" --interpreter "$(pnpm exec which bun)" --cwd "$PWD"`,
    '',
  ].join('\n');

  await fsPromises.writeFile(
    path.join(scriptsDir, 'good-command.sh'),
    content,
    { encoding: 'utf8', mode: 0o755 },
  );
}
