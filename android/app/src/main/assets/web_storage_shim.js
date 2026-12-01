(function () {
    "use strict";

    var bridge = window.FileSafeAndroid;
    if (!bridge || typeof bridge.storageGet !== "function") return;

    var cache = null;

    function all() {
        if (cache) return cache;
        cache = {};
        try {
            var raw = bridge.storageKeys();
            var keys = raw ? JSON.parse(raw) : [];
            for (var i = 0; i < keys.length; i++) {
                var value = bridge.storageGet(keys[i]);
                if (value !== null && value !== undefined) {
                    cache[keys[i]] = String(value);
                }
            }
        } catch (e) {
            cache = {};
        }
        return cache;
    }

    var store = {
        getItem: function (key) {
            var data = all();
            key = String(key);
            return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
        },
        setItem: function (key, value) {
            var data = all();
            key = String(key);
            var text = String(value);
            data[key] = text;
            try {
                bridge.storageSet(key, text);
            } catch (e) { }
        },
        removeItem: function (key) {
            var data = all();
            key = String(key);
            delete data[key];
            try {
                bridge.storageRemove(key);
            } catch (e) { }
        },
        clear: function () {
            cache = {};
            try {
                bridge.storageClear();
            } catch (e) { }
        },
        key: function (index) {
            var keys = Object.keys(all());
            var i = Number(index);
            if (!isFinite(i) || i < 0 || i >= keys.length) return null;
            return keys[i];
        }
    };

    try {
        Object.defineProperty(store, "length", {
            get: function () {
                return Object.keys(all()).length;
            }
        });

        Object.defineProperty(window, "localStorage", {
            configurable: true,
            get: function () {
                return store;
            }
        });
    } catch (e) { }
})();