.PHONY: dependencies extension


dependencies:
	@docker run -ti --rm --network host -v $(CURDIR):/build --workdir /build pnpm:10.8.1 sh -c \
		"apt update && apt -y full-upgrade && apt -y install git && npm install -g @vscode/vsce && pnpm install"


extension:
	@docker run -ti --rm --network host -v $(CURDIR):/build --workdir /build pnpm:10.8.1 sh -c \
		"apt update && apt -y full-upgrade && apt -y install git && npm install -g @vscode/vsce && pnpm install && pnpm vsix"
