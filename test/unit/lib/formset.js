/**
 * The MIT License (MIT)
 *
 * Copyright (c) 2017 GochoMugo <mugo@forfuture.co.ke>
 * Copyright (c) 2017 Forfuture LLC <we@forfuture.co.ke>
 */

// built-in modules
const assert = require("assert");
const EventEmitter = require("events");

// own modules
const mau = require("../../..");
const Form = require("../../../lib/form");
const MemoryStore = require("../../../store/memory");

describe("FormSet", function () {
    it("is exported as a Function/Constructor", function () {
        assert.equal(typeof mau.FormSet, "function");
    });
    it("sub-classes EventEmitter", function () {
        const formset = new mau.FormSet();
        assert.ok(formset instanceof EventEmitter);
    });

    describe("#options", function () {
        it("is the options provided to constructor()", function () {
            const options = {};
            const formset = new mau.FormSet(options);
            assert.strictEqual(options, formset.options);
        });
        it(".prefix defaults to 'form:'", function () {
            const formset = new mau.FormSet();
            assert.equal("form:", formset.options.prefix);
        });
        it(".store defaults to a new memory store", function () {
            const formset = new mau.FormSet();
            assert.ok(formset.options.store instanceof MemoryStore);
            const formset2 = new mau.FormSet();
            assert.notStrictEqual(
                formset.options.store,
                formset2.options.store,
                "Same memory store reused.",
            );
        });
        it(".ttl defaults to +Infinity", function () {
            const formset = new mau.FormSet();
            assert.equal(+Infinity, formset.options.ttl);
        });
    });

    describe("#addForm()", function () {
        let formset;

        beforeEach(function () {
            formset = new mau.FormSet();
        });
        it("[#getForms()] adds form", function () {
            let forms = formset.getForms();
            assert.equal(forms.length, 0);
            formset.addForm("name", []);
            forms = formset.getForms();
            assert.ok(forms.length);
        });
        it("returns the added form", function () {
            const form = formset.addForm("name", []);
            assert.ok(form instanceof Form);
        });
    });

    describe("#processForm()", function () {
        // TODO: de-dup this init code! Keep it DRY!
        const formName = "form";
        const queries = [
            {
                name: "query",
                text: "query text",
            },
        ];
        const chatID = "12345";
        const ref = {};
        let formset;

        beforeEach(function () {
            formset = new mau.FormSet();
            formset.addForm(formName, queries);
        });
        it("[#on('query')] processes query", function (done) {
            const _done = multiDone(2, done);
            formset.on("query", function (query, _ref) {
                assert.ok(query, "Query not passed.");
                assert.equal(
                    query.text,
                    queries[0].text,
                    "Incorrect query text.",
                );
                assert.ok(_ref, "Reference not passed.");
                assert.strictEqual(_ref, ref, "Incorrect reference passed.");
                return _done();
            });
            _done.wrap(formset.processForm(formName, chatID, ref));
        });
        it("throws FormNotFoundError if form is not found", async function () {
            await assert.rejects(
                formset.processForm("404", chatID, ref),
                (error) => {
                    assert.ok(
                        error instanceof mau.errors.FormNotFoundError,
                        "Error thrown is not a FormNotFoundError instance.",
                    );
                    return true;
                },
            );
        });
        it("throws BusyError if form is already being processed", async function () {
            await formset.processForm(formName, chatID, ref);
            formset.addForm("another", []);
            await assert.rejects(
                formset.processForm("another", chatID, ref),
                (error) => {
                    assert.ok(
                        error instanceof mau.errors.BusyError,
                        "Error thrown is not a BusyError instance.",
                    );
                    return true;
                },
            );
        });
    });

    describe("#process()", function () {
        // TODO: de-dup this init code! Keep it DRY!
        const formName = "form";
        const queries = [
            {
                name: "query #1",
                text: "query text #1",
            },
            {
                name: "query #2",
                text: "query text #2",
            },
        ];
        const chatID = "12345";
        const ref = {};
        let formset;

        beforeEach(function (done) {
            const _done = multiDone(2, done);
            formset = new mau.FormSet();
            formset.addForm(formName, queries);
            formset.on("query", () => _done());
            _done.wrap(formset.processForm(formName, chatID, ref));
        });
        it("[#on('query')] processes query", function (done) {
            const _done = multiDone(2, done);
            formset.on("query", function (query, _ref) {
                assert.ok(query, "Query not passed.");
                assert.equal(
                    query.text,
                    queries[1].text,
                    "Incorrect query text.",
                );
                assert.ok(_ref, "Reference not passed.");
                assert.strictEqual(_ref, ref, "Incorrect reference passed.");
                return _done();
            });
            _done.wrap(formset.process(chatID, "answer", ref));
        });
        it("throws FormNotFoundError if form is not found", async function () {
            formset.options.store = new MemoryStore();
            await assert.rejects(
                formset.process(chatID, "answer", ref),
                (error) => {
                    assert.ok(
                        error instanceof mau.errors.FormNotFoundError,
                        "Error thrown is not a FormNotFoundError instance.",
                    );
                    return true;
                },
            );
        });
    });

    describe("#_process()", function () {
        // TODO: de-dup this init code! Keep it DRY!
        const formName = "form";
        const queries = [
            {
                name: "query #1",
                text: "query text #1",
            },
            {
                name: "query #2",
                text: "query text #2",
            },
        ];
        const chatID = "12345";
        const ref = {};
        const answer = "answer";
        let formset;
        let sid;

        beforeEach(function (done) {
            const _done = multiDone(2, done);
            formset = new mau.FormSet();
            sid = formset._prefix(chatID);
            formset.addForm(formName, queries);
            formset.on("query", () => _done());
            _done.wrap(formset.processForm(formName, chatID, ref));
        });
        it("updates session using store", async function () {
            await formset.process(chatID, answer, ref);
            const session = await formset.options.store.get(sid);
            assert.ok(session, "Session not found.");
            assert.equal(
                session.version,
                mau.constants.SESSION_VERSION,
                "Incorrect session version.",
            );
            assert.equal(session.form, formName, "Incorrect form name.");
            assert.equal(
                session.answers[queries[0].name],
                answer,
                "Saved answer not same.",
            );
        });
        it("deletes session if form is complete", async function () {
            const [form] = formset.getForms();
            delete form.queries[1];
            await formset.process(chatID, answer, ref);
            const session = await formset.options.store.get(sid);
            assert.ok(!session, "Session found; not destroyed.");
        });
        it("invokes the form completion callback if done", function (done) {
            const _done = multiDone(2, done);
            const [form] = formset.getForms();
            delete form.queries[1];
            form.options.cb = function (answers, _ref) {
                assert.ok(answers, "Answers not passed.");
                assert.strictEqual(_ref, ref, "Incorrect reference passed.");
                return _done();
            };
            _done.wrap(formset.process(chatID, answer, ref));
        });
        it("throws SessionError if session has different version", async function () {
            const session = await formset.options.store.get(sid);
            assert.ok(session, "Session not found.");
            session.version = mau.constants.SESSION_VERSION + 1;
            await formset.options.store.put(sid, session, {});
            await assert.rejects(
                formset.process(chatID, answer, ref),
                (error) => {
                    assert.ok(
                        error instanceof mau.errors.SessionError,
                        "Error thrown is not a SessionError instance.",
                    );
                    return true;
                },
            );
        });
        it("undoes session put when abort signal fires (no existing session)", async function () {
            const chatID3 = "99999";
            const sid3 = formset._prefix(chatID3);
            const controller = new AbortController();

            // Start fresh form with signal (no beforeEach state)
            formset
                .processForm(formName, chatID3, ref, {
                    signal: controller.signal,
                })
                .catch(() => {});

            // Allow first query to be processed
            await new Promise((resolve) => {
                formset.once("query", resolve);
            });

            // Verify session was saved after first query
            let session = await formset.options.store.get(sid3);
            assert.ok(
                session,
                "Session not found after first query processing.",
            );

            // Now abort and expect the session to be deleted
            controller.abort();

            // Give the abort handler time to execute
            await new Promise((resolve) => setTimeout(resolve, 100));

            session = await formset.options.store.get(sid3);
            assert.ok(!session, "Session should be deleted after abort.");
        });
        it("undoes session put when abort signal fires (restores existing session to previous state)", async function () {
            const chatID7 = "77711";
            const sid7 = formset._prefix(chatID7);

            // Create initial session by processing the form without signal
            formset.processForm(formName, chatID7, ref).catch(() => {});
            await new Promise((resolve) => {
                formset.once("query", resolve);
            });

            // Get the initial session state (after first query)
            const initialSession = await formset.options.store.get(sid7);
            assert.ok(initialSession, "Initial session not found.");
            const initialAnswers = JSON.stringify(initialSession.answers);

            // Now process the second query with abort signal (this should update the session)
            const controller2 = new AbortController();

            // Start processing with abort signal
            formset
                .process(chatID7, "new answer", ref, {
                    signal: controller2.signal,
                })
                .catch(() => {});

            // Give process time to update the session, then abort
            await new Promise((resolve) => setTimeout(resolve, 50));
            controller2.abort();

            // Give abort handler time to execute
            await new Promise((resolve) => setTimeout(resolve, 150));

            // Verify session still exists but was restored to initial state
            const restoredSession = await formset.options.store.get(sid7);
            assert.ok(
                restoredSession,
                "Session should still exist after abort.",
            );
            const restoredAnswers = JSON.stringify(restoredSession.answers);
            assert.equal(
                initialAnswers,
                restoredAnswers,
                "Answers should be restored to initial state.",
            );
        });
        it("undoes session del when abort signal fires", async function () {
            const chatID4 = "88888";
            const sid4 = formset._prefix(chatID4);
            const controller = new AbortController();

            // Create a one-query form to test session deletion on abort
            formset.addForm("onequery", [{ name: "q1", text: "Question 1" }]);

            // Start fresh form with signal
            formset
                .processForm("onequery", chatID4, ref, {
                    signal: controller.signal,
                })
                .catch(() => {});

            // Wait for first query
            await new Promise((resolve) => {
                formset.once("query", resolve);
            });

            // Verify session was saved
            let session = await formset.options.store.get(sid4);
            assert.ok(session, "Session not found after first query.");

            // Complete the form (this will delete the session)
            await formset
                .process(chatID4, "answer", ref, { signal: controller.signal })
                .catch(() => {});

            // Give time for session deletion
            await new Promise((resolve) => setTimeout(resolve, 50));

            // Verify session was deleted
            session = await formset.options.store.get(sid4);
            assert.ok(
                !session,
                "Session should be deleted after form completion.",
            );

            // Now abort and expect the session to be restored
            controller.abort();

            // Give the abort handler time to execute
            await new Promise((resolve) => setTimeout(resolve, 100));

            session = await formset.options.store.get(sid4);
            assert.ok(session, "Session should be restored after abort.");
        });
        it("emits error event if undo operation fails", function (done) {
            const chatID6 = "66666";
            const controller = new AbortController();
            let callCount = 0;

            const errorListener = function (error) {
                formset.removeListener("error", errorListener);
                assert.ok(
                    error instanceof Error,
                    "Error event did not emit Error instance.",
                );
                assert.strictEqual(
                    error.code,
                    "ESESSUNDO",
                    "Error should be SessionUndoError.",
                );
                assert.strictEqual(
                    error.chatID,
                    chatID6,
                    "Error should contain the correct chatID.",
                );
                done();
            };
            formset.on("error", errorListener);

            // Setup store to fail on undo attempts
            const originalDel = formset.options.store.del.bind(
                formset.options.store,
            );
            formset.options.store.del = async function (sid) {
                callCount++;
                // On first delete (normal put undo), fail to trigger error
                if (callCount === 1) {
                    throw new Error("Store error on undo");
                }
                return originalDel(sid);
            };

            // Start a fresh form with signal
            formset
                .processForm(formName, chatID6, ref, {
                    signal: controller.signal,
                })
                .catch(() => {});

            // Wait for query, then abort to trigger undo
            formset.once("query", () => {
                controller.abort();
            });
        });
    });
});

function multiDone(num, done) {
    let todo = num;
    const _done = function (error) {
        assert.ifError(error);
        if (--todo === 0) {
            done();
        }
    };
    _done.wrap = function (promise) {
        promise.then(() => _done()).catch(_done);
    };
    return _done;
}
