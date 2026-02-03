.PHONY: build build-viewer install clean

FRONTEND_DIR := ../../frontend
VIEWER_DIR := ./viewer

build: build-viewer
	go build -o profer .

build-viewer:
	cd $(FRONTEND_DIR) && npm run build:standalone
	rm -rf $(VIEWER_DIR)
	cp -r $(FRONTEND_DIR)/dist-standalone $(VIEWER_DIR)

install: build
	go install .

clean:
	rm -rf $(VIEWER_DIR)
	rm -f profer
