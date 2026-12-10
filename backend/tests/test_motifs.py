from analysis.motifs import motifs_uci


def test_knight_fork_of_king_and_rook():
    # Nc7+ forks king e8 and rook a8, then takes the rook.
    fen = "r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1"
    assert "fork" in motifs_uci(fen, ["b5c7", "e8d7", "c7a8"])


def test_defended_square_is_no_fork():
    # The bishop on d8 covers c7: the knight would just be lost.
    fen = "r2bk3/8/8/1N6/8/8/8/4K3 w - - 0 1"
    assert "fork" not in motifs_uci(fen, ["b5c7", "d8c7"])


def test_hanging_piece():
    fen = "4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1"
    assert motifs_uci(fen, ["d1d5"]) == ["hangingPiece"]


def test_defended_piece_is_not_hanging():
    fen = "4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1"
    assert "hangingPiece" not in motifs_uci(fen, ["d1d5"])


def test_back_rank_mate_in_one():
    fen = "6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1"
    assert motifs_uci(fen, ["a1a8"]) == ["backRankMate", "mate", "mateIn1"]


def test_smothered_mate():
    fen = "6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1"
    assert motifs_uci(fen, ["g5f7"]) == ["mate", "mateIn1", "smotheredMate"]


def test_mate_in_two_counts_own_moves():
    # Rb7 cuts off the king, Ra8 mates. Not a back-rank mate: the rook, not the king's own
    # pieces, closes the second rank.
    fen = "7k/8/8/8/8/8/1R6/R5K1 w - - 0 1"
    assert motifs_uci(fen, ["b2b7", "h8g8", "a1a8"]) == ["mate", "mateIn2"]


def test_promotion_and_under_promotion():
    assert "promotion" in motifs_uci("8/P6k/8/8/8/8/8/K7 w - - 0 1", ["a7a8q"])
    assert "underPromotion" in motifs_uci("8/P6k/8/8/8/8/8/K7 w - - 0 1", ["a7a8n"])


def test_empty_line():
    assert motifs_uci("4k3/8/8/8/8/8/8/4K3 w - - 0 1", []) == []


def test_hanging_piece_needs_to_keep_the_material():
    # Rxd5 takes a loose knight, but Rxh2 wins the queen in return.
    fen = "4k2r/8/8/3n4/8/8/7Q/3RK3 w - - 0 1"
    assert motifs_uci(fen, ["d1d5"]) == ["hangingPiece"]
    assert "hangingPiece" not in motifs_uci(fen, ["d1d5", "h8h2", "e1f1"])
