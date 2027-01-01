# Build outside the read-only source tree. Keep Linux CMake targets independent.
DEVKITPRO ?= /opt/devkitpro
export PATH := $(DEVKITPRO)/devkitA64/bin:$(DEVKITPRO)/tools/bin:$(PATH)
NX := $(DEVKITPRO)/libnx
SRC := $(dir $(abspath $(lastword $(MAKEFILE_LIST))))
ARCH := -march=armv8-a+crc+crypto -mtune=cortex-a57 -mtp=soft -fPIE
CXX := $(DEVKITPRO)/devkitA64/bin/aarch64-none-elf-g++

NagiBoot.nro: NagiBoot.elf NagiBoot.nacp $(SRC)icon.jpg
	elf2nro $< $@ --icon=$(SRC)icon.jpg --nacp=NagiBoot.nacp

NagiBoot.nacp:
	nacptool --create "Nagi" "Nagi contributors" "0.1.1" $@

NagiBoot.elf: $(SRC)main.cpp $(SRC)probe.hpp $(SRC)boot.hpp
	$(CXX) $(ARCH) -std=gnu++17 -O2 -Wall -Wextra -fno-exceptions -fno-rtti \
	    -D__SWITCH__ -isystem $(NX)/include -specs=$(NX)/switch.specs \
	    $< -L$(NX)/lib -lnx -o $@
