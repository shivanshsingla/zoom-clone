def test_chat_1_self_conversation_auto_provisioned(client):
    res = client.get("/api/chat/conversations")
    assert res.status_code == 200
    body = res.json()
    assert body["workspace_mode"] == "demo_self_workspace"
    assert body["total"] >= 1
    self_conv = body["items"][0]
    assert self_conv["slug"] == "self-workspace"
    assert self_conv["kind"] == "self"
    assert "(You)" in self_conv["title"]


def test_chat_2_send_search_edit_star_delete_persistence(client):
    convs = client.get("/api/chat/conversations").json()["items"]
    conv_id = convs[0]["id"]

    # Send multiline + emoji message
    send_res = client.post(
        f"/api/chat/conversations/{conv_id}/messages",
        json={"content": "Line 1 agenda 🚀\nLine 2 action items"},
    )
    assert send_res.status_code == 201
    msg1 = send_res.json()
    assert msg1["content"] == "Line 1 agenda 🚀\nLine 2 action items"
    assert msg1["is_edited"] is False
    assert msg1["is_own"] is True

    send_res2 = client.post(
        f"/api/chat/conversations/{conv_id}/messages",
        json={"content": "Remember quarterly sync at 4 PM"},
    )
    assert send_res2.status_code == 201
    msg2_id = send_res2.json()["id"]

    # List & search messages
    all_msgs = client.get(f"/api/chat/conversations/{conv_id}/messages").json()
    assert all_msgs["total"] == 2

    filtered = client.get(
        f"/api/chat/conversations/{conv_id}/messages", params={"q": "quarterly"}
    ).json()
    assert filtered["total"] == 1
    assert filtered["items"][0]["id"] == msg2_id

    # Edit & star first message
    edit_res = client.patch(
        f"/api/chat/messages/{msg1['id']}",
        json={"content": "Updated agenda ✅", "is_starred": True},
    )
    assert edit_res.status_code == 200
    edited = edit_res.json()
    assert edited["content"] == "Updated agenda ✅"
    assert edited["is_edited"] is True
    assert edited["is_starred"] is True
    assert edited["updated_at"] is not None

    # Delete second message
    del_res = client.delete(f"/api/chat/messages/{msg2_id}")
    assert del_res.status_code == 200
    assert del_res.json()["status"] == "deleted"

    after_del = client.get(f"/api/chat/conversations/{conv_id}/messages").json()
    assert after_del["total"] == 1
    assert after_del["items"][0]["id"] == msg1["id"]


def test_chat_3_create_note_thread_and_validation(client):
    # Empty message rejected
    convs = client.get("/api/chat/conversations").json()["items"]
    conv_id = convs[0]["id"]
    empty_msg = client.post(
        f"/api/chat/conversations/{conv_id}/messages",
        json={"content": "   \n  "},
    )
    assert empty_msg.status_code == 422

    # Missing conversation returns 404
    missing = client.get("/api/chat/conversations/999999/messages")
    assert missing.status_code == 404

    # Create personal note thread
    note_res = client.post(
        "/api/chat/conversations",
        json={"title": "Sprint Notes", "is_starred": True},
    )
    assert note_res.status_code == 201
    note = note_res.json()
    assert note["title"] == "Sprint Notes"
    assert note["kind"] == "note"
    assert note["is_starred"] is True
